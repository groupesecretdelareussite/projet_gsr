-- ============================================================================
-- Migration 034 : double authentification (AAL2) imposée aussi en base
-- Audit sécurité 2026-11-30 — faille E1 (contournement de la 2FA).
--
-- Jusqu'ici, la 2FA n'était vérifiée que par l'application (cookie
-- d'activité). Un agent connu par son seul mot de passe (session AAL1)
-- pouvait interroger l'API Supabase directement (clé anon publique + son
-- jeton) et lire/écrire tout ce que RLS autorise à son rôle, ou appeler les
-- fonctions RPC (SECURITY DEFINER, qui contournent RLS).
--
-- Règle posée ici (recommandation Supabase) : un compte qui a une 2FA active
-- (facteur TOTP vérifié) doit présenter une session AAL2 ; un compte sans
-- 2FA garde l'accès en AAL1, comme avant (2FA non obligatoire, décision
-- client 2026-11-30).
--
--   1. public.aal_conforme() : fonction de contrôle unique.
--   2. Une politique RLS RESTRICTIVE « mfa_aal2_obligatoire » sur chaque
--      table (public, td) et sur storage.objects, pour le rôle authenticated
--      (s'ajoute en ET aux politiques existantes ; n'élargit jamais rien).
--      anon (vitrine publique) et service_role (serveur) ne sont pas touchés.
--   3. La même garde au début des 6 fonctions RPC SECURITY DEFINER
--      appelables par un utilisateur connecté (corps repris à l'identique de
--      leur dernière version, 028/029).
--
-- ORDRE D'APPLICATION : APRÈS le déploiement du code de la même correction
-- (branche fix/securite-2fa-aal2). L'ancien code laissait passer une
-- connexion par code de secours en AAL1 avec un facteur actif : cette
-- migration la bloquerait. Le nouveau code supprime le facteur dans ce cas.
-- À appliquer sur les deux instances (test puis production).
-- PRÉREQUIS : sql/037 déjà appliquée (fonction public.est_coordonnateur_actif,
-- contrôle de rôle sans piège NULL — faille C2 du 2026-12-01).
--
-- Annulation (si besoin) :
--   do $$ declare t record; begin
--     for t in select schemaname, tablename from pg_tables
--              where schemaname in ('public','td') and rowsecurity loop
--       execute format('drop policy if exists mfa_aal2_obligatoire on %I.%I', t.schemaname, t.tablename);
--     end loop; end $$;
--   drop policy if exists mfa_aal2_obligatoire on storage.objects;
--   puis rejouer les définitions de fonctions de 037 et 029 (JAMAIS celles de
--   028 : leur contrôle de rôle est contournable, voir 037).
-- ============================================================================

-- 1. Fonction de contrôle ---------------------------------------------------
-- SECURITY DEFINER : lit auth.mfa_factors, non lisible par authenticated.
-- Vrai si la session est AAL2, ou si l'utilisateur n'a aucun facteur vérifié.
CREATE OR REPLACE FUNCTION public.aal_conforme()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT coalesce((auth.jwt() ->> 'aal') = 'aal2', false)
      OR NOT EXISTS (
        SELECT 1 FROM auth.mfa_factors f
        WHERE f.user_id = auth.uid() AND f.status = 'verified'
      );
$$;

REVOKE EXECUTE ON FUNCTION public.aal_conforme() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aal_conforme() TO authenticated, service_role;

-- 2. Politique restrictive sur toutes les tables protégées par RLS ----------
-- `(select ...)` : évaluée une seule fois par requête, pas à chaque ligne.
DO $$
DECLARE
  t record;
BEGIN
  FOR t IN
    SELECT schemaname, tablename FROM pg_tables
    WHERE schemaname IN ('public', 'td') AND rowsecurity
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS mfa_aal2_obligatoire ON %I.%I', t.schemaname, t.tablename);
    EXECUTE format(
      'CREATE POLICY mfa_aal2_obligatoire ON %I.%I AS RESTRICTIVE FOR ALL TO authenticated '
      'USING ((SELECT public.aal_conforme())) WITH CHECK ((SELECT public.aal_conforme()))',
      t.schemaname, t.tablename
    );
  END LOOP;
END $$;

-- Fichiers (bucket privé galerie-admin) : même règle.
DROP POLICY IF EXISTS mfa_aal2_obligatoire ON storage.objects;
CREATE POLICY mfa_aal2_obligatoire ON storage.objects
  AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT public.aal_conforme()))
  WITH CHECK ((SELECT public.aal_conforme()));

-- 3. Fonctions RPC SECURITY DEFINER : garde 2FA en tête --------------------

-- public.assigner_sites_superviseur (dernière version : 028_securite_fonctions_search_path.sql), garde 2FA ajoutée
CREATE OR REPLACE FUNCTION public.assigner_sites_superviseur(
  p_user_id uuid,
  p_site_ids integer[]
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  -- 034 : session 2FA validée (AAL2) obligatoire si le compte a une 2FA active.
  IF NOT public.aal_conforme() THEN
    RAISE EXCEPTION 'Double authentification requise';
  END IF;

  IF NOT public.est_coordonnateur_actif() THEN
    RAISE EXCEPTION 'Non autorisé : réservé au coordonnateur';
  END IF;

  DELETE FROM public.user_sites WHERE user_id = p_user_id;
  INSERT INTO public.user_sites (user_id, site_id)
  SELECT p_user_id, unnest(p_site_ids);
END;
$$;

-- public.valider_fin_annee (dernière version : 028_securite_fonctions_search_path.sql), garde 2FA ajoutée
CREATE OR REPLACE FUNCTION public.valider_fin_annee(
  p_nouvelle_libelle text,
  p_nouvelle_date_debut date,
  p_nouvelle_date_fin date
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  -- 034 : session 2FA validée (AAL2) obligatoire si le compte a une 2FA active.
  IF NOT public.aal_conforme() THEN
    RAISE EXCEPTION 'Double authentification requise';
  END IF;

  IF NOT public.est_coordonnateur_actif() THEN
    RAISE EXCEPTION 'Non autorisé : réservé au coordonnateur';
  END IF;

  -- 1. Créer la nouvelle année scolaire
  INSERT INTO public.annees_scolaires (libelle, date_debut, date_fin, statut)
  VALUES (p_nouvelle_libelle, p_nouvelle_date_debut, p_nouvelle_date_fin, 'en_cours');

  -- 2. Clôturer l'ancienne
  UPDATE public.annees_scolaires SET statut = 'terminee' WHERE statut = 'en_pause';

  -- 3. Appliquer les décisions "passe"
  UPDATE public.eleves e
  SET classe_id = d.nouvelle_classe_id
  FROM public.decisions_passage d
  WHERE d.eleve_id = e.id
    AND d.decision = 'passe'
    AND d.nouvelle_classe_id IS NOT NULL;

  -- 4. Supprimer définitivement les élèves sortant / encore suspendus
  DELETE FROM public.eleves e
  WHERE e.id IN (SELECT eleve_id FROM public.decisions_passage WHERE decision = 'sortant')
     OR e.statut = 'suspendu';

  -- 5. Purger les logs applicatifs des élèves désormais absents de `eleves`
  DELETE FROM public.log_whatsapp
  WHERE matricule NOT IN (SELECT matricule FROM public.eleves);

  DELETE FROM public.paiements_supprimes
  WHERE matricule NOT IN (SELECT matricule FROM public.eleves);

  -- 6. Purger la table tampon des décisions
  TRUNCATE public.decisions_passage;

  -- 7. Récompenses de fin d'année
  UPDATE public.recompenses_fin_annee
  SET date_distribution = now()
  WHERE annee_scolaire_id IN (
    SELECT id FROM public.annees_scolaires WHERE statut = 'terminee'
  )
  AND date_distribution IS NULL;

EXCEPTION WHEN OTHERS THEN
  RAISE;
END;
$$;

-- td.arbitrer_creneau (dernière version : 028_securite_fonctions_search_path.sql), garde 2FA ajoutée
CREATE OR REPLACE FUNCTION td.arbitrer_creneau(
  p_creneau_id integer,
  p_professeur_id integer
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = td, public, pg_temp
AS $$
BEGIN
  -- 034 : session 2FA validée (AAL2) obligatoire si le compte a une 2FA active.
  IF NOT public.aal_conforme() THEN
    RAISE EXCEPTION 'Double authentification requise';
  END IF;

  IF NOT public.est_coordonnateur_actif() THEN
    RAISE EXCEPTION 'Non autorisé : réservé au coordonnateur';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM td.postulations p_autre
    JOIN td.creneaux c_autre ON c_autre.id = p_autre.creneau_id
    JOIN td.creneaux c_ref ON c_ref.id = p_creneau_id
    WHERE p_autre.professeur_id = p_professeur_id
      AND p_autre.statut_validation = 'Valide'
      AND c_autre.id != p_creneau_id
      AND c_autre.date_td = c_ref.date_td
      AND c_autre.heure_debut < c_ref.heure_fin
      AND c_autre.heure_fin > c_ref.heure_debut
  ) THEN
    RAISE EXCEPTION 'Ce professeur est déjà validé sur un créneau qui chevauche celui-ci.';
  END IF;

  UPDATE td.postulations SET statut_validation = 'Valide'
  WHERE creneau_id = p_creneau_id AND professeur_id = p_professeur_id;

  UPDATE td.postulations SET statut_validation = 'Refuse'
  WHERE creneau_id = p_creneau_id AND professeur_id != p_professeur_id
    AND statut_validation = 'En attente';

  -- Règle A : vrai chevauchement
  UPDATE td.postulations
  SET statut_validation = 'Refuse'
  WHERE professeur_id = p_professeur_id
    AND statut_validation = 'En attente'
    AND creneau_id IN (
      SELECT c_autre.id
      FROM td.creneaux c_autre
      JOIN td.creneaux c_ref ON c_ref.id = p_creneau_id
      WHERE c_autre.id != p_creneau_id
        AND c_autre.date_td = c_ref.date_td
        AND c_autre.heure_debut < c_ref.heure_fin
        AND c_autre.heure_fin > c_ref.heure_debut
    );

  UPDATE td.creneaux SET statut_creneau = 'cloture' WHERE id = p_creneau_id;

EXCEPTION WHEN OTHERS THEN
  RAISE;
END;
$$;

-- td.affecter_directement_creneau (dernière version : 028_securite_fonctions_search_path.sql), garde 2FA ajoutée
CREATE OR REPLACE FUNCTION td.affecter_directement_creneau(
  p_creneau_id integer,
  p_professeur_id integer
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = td, public, pg_temp
AS $$
BEGIN
  -- 034 : session 2FA validée (AAL2) obligatoire si le compte a une 2FA active.
  IF NOT public.aal_conforme() THEN
    RAISE EXCEPTION 'Double authentification requise';
  END IF;

  IF NOT public.est_coordonnateur_actif() THEN
    RAISE EXCEPTION 'Non autorisé : réservé au coordonnateur';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM td.creneaux WHERE id = p_creneau_id AND statut_creneau = 'public'
  ) THEN
    RAISE EXCEPTION 'Ce créneau n''est plus ouvert aux candidatures ou à l''affectation.';
  END IF;

  -- Garde anti-chevauchement
  IF EXISTS (
    SELECT 1
    FROM td.postulations p_autre
    JOIN td.creneaux c_autre ON c_autre.id = p_autre.creneau_id
    JOIN td.creneaux c_ref ON c_ref.id = p_creneau_id
    WHERE p_autre.professeur_id = p_professeur_id
      AND p_autre.statut_validation = 'Valide'
      AND c_autre.id != p_creneau_id
      AND c_autre.date_td = c_ref.date_td
      AND c_autre.heure_debut < c_ref.heure_fin
      AND c_autre.heure_fin > c_ref.heure_debut
  ) THEN
    RAISE EXCEPTION 'Ce professeur est déjà validé sur un créneau qui chevauche celui-ci.';
  END IF;

  -- 1. Insérer ou mettre à jour la postulation du professeur choisi à "Valide"
  INSERT INTO td.postulations (creneau_id, professeur_id, statut_validation)
  VALUES (p_creneau_id, p_professeur_id, 'Valide')
  ON CONFLICT (creneau_id, professeur_id)
  DO UPDATE SET statut_validation = 'Valide';

  -- 2. Refuser les autres candidatures en attente sur ce créneau
  UPDATE td.postulations
  SET statut_validation = 'Refuse'
  WHERE creneau_id = p_creneau_id
    AND professeur_id != p_professeur_id
    AND statut_validation = 'En attente';

  -- 3. Règle A : Refuser les autres candidatures en attente de ce même professeur sur les créneaux chevauchants
  UPDATE td.postulations
  SET statut_validation = 'Refuse'
  WHERE professeur_id = p_professeur_id
    AND statut_validation = 'En attente'
    AND creneau_id IN (
      SELECT c_autre.id
      FROM td.creneaux c_autre
      JOIN td.creneaux c_ref ON c_ref.id = p_creneau_id
      WHERE c_autre.id != p_creneau_id
        AND c_autre.date_td = c_ref.date_td
        AND c_autre.heure_debut < c_ref.heure_fin
        AND c_autre.heure_fin > c_ref.heure_debut
    );

  -- 4. Clôturer le créneau
  UPDATE td.creneaux SET statut_creneau = 'cloture' WHERE id = p_creneau_id;

EXCEPTION WHEN OTHERS THEN
  RAISE;
END;
$$;

-- public.resolve_staff_email (dernière version : 028_securite_fonctions_search_path.sql), garde 2FA ajoutée
CREATE OR REPLACE FUNCTION public.resolve_staff_email(p_username text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  -- 034 : session 2FA validée (AAL2) obligatoire si le compte a une 2FA active.
  IF NOT public.aal_conforme() THEN
    RAISE EXCEPTION 'Double authentification requise';
  END IF;

  RETURN (SELECT email FROM public.users WHERE username = p_username AND actif = true LIMIT 1);
END;
$$;

-- public.enregistrer_paiement_atomique (dernière version : 029_paiements_concurrence.sql), garde 2FA ajoutée
CREATE OR REPLACE FUNCTION public.enregistrer_paiement_atomique(
  p_eleve_id integer,
  p_mois_souscription text,
  p_montant_paye numeric,
  p_date_paiement date,
  p_mode_paiement text,
  p_enregistre_par uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_classe_id integer;
  v_statut text;
  v_college text;
  v_montant_frais numeric;
  v_annee_id integer;
  v_annee_libelle text;
  v_exo_motif text;
  v_total_deja_paye numeric;
  v_reste numeric;
  v_nouveau_paiement_id integer;
  v_total_apres numeric;
  v_reste_apres numeric;
BEGIN
  -- 034 : session 2FA validée (AAL2) obligatoire si le compte a une 2FA active.
  IF NOT public.aal_conforme() THEN
    RAISE EXCEPTION 'Double authentification requise';
  END IF;

  -- 1. Verrouiller la ligne de l'élève pour sérialiser tout paiement sur cet élève
  SELECT classe_id, statut, college INTO v_classe_id, v_statut, v_college
  FROM public.eleves
  WHERE id = p_eleve_id
  FOR UPDATE;

  IF NOT FOUND OR v_statut <> 'actif' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Élève introuvable ou suspendu');
  END IF;

  -- 2. Récupérer l'année scolaire en cours
  SELECT id, libelle INTO v_annee_id, v_annee_libelle
  FROM public.annees_scolaires
  WHERE statut = 'en_cours'
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Aucune année scolaire en cours');
  END IF;

  -- 3. Vérifier les frais TD configurés
  SELECT montant INTO v_montant_frais
  FROM public.frais_td
  WHERE classe_id = v_classe_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Aucun montant de frais TD configuré pour cette classe');
  END IF;

  -- 4. Vérifier exonération
  SELECT motif INTO v_exo_motif
  FROM public.mois_exoneres
  WHERE eleve_id = p_eleve_id
    AND mois_souscription = p_mois_souscription
    AND annee_scolaire_id = v_annee_id;

  IF FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Ce mois est exonéré ou déjà pris en charge (' || v_exo_motif || '). Aucun paiement requis.');
  END IF;

  -- 5. Calculer le total déjà payé (grâce au FOR UPDATE sur eleves, aucun paiement concurrent n'a pu s'insérer)
  SELECT COALESCE(SUM(montant_paye), 0) INTO v_total_deja_paye
  FROM public.paiements
  WHERE eleve_id = p_eleve_id
    AND mois_souscription = p_mois_souscription
    AND annee_scolaire_id = v_annee_id;

  v_reste := GREATEST(0, v_montant_frais - v_total_deja_paye);

  IF p_montant_paye > v_reste THEN
    RETURN jsonb_build_object('success', false, 'error', 'Le montant dépasse le reste dû (' || v_reste || ' F)');
  END IF;

  -- 6. Insérer le paiement
  INSERT INTO public.paiements (
    eleve_id,
    mois_souscription,
    montant_paye,
    date_paiement,
    mode_paiement,
    annee_scolaire_id,
    enregistre_par
  ) VALUES (
    p_eleve_id,
    p_mois_souscription,
    p_montant_paye,
    p_date_paiement,
    p_mode_paiement,
    v_annee_id,
    p_enregistre_par
  ) RETURNING id INTO v_nouveau_paiement_id;

  v_total_apres := v_total_deja_paye + p_montant_paye;
  v_reste_apres := GREATEST(0, v_montant_frais - v_total_apres);

  RETURN jsonb_build_object(
    'success', true,
    'last_paiement_id', v_nouveau_paiement_id,
    'reste_apres_paiement', v_reste_apres,
    'montant_attendu', v_montant_frais,
    'college', v_college,
    'annee_libelle', v_annee_libelle,
    'annee_id', v_annee_id
  );
END;
$$;

-- Vérification après application (doit lister toutes les tables public/td + storage.objects) :
--   select schemaname, tablename from pg_policies where policyname = 'mfa_aal2_obligatoire' order by 1, 2;
