-- ============================================================================
-- Migration 037 : contrôle de rôle des fonctions SQL contournable par un
-- anonyme (revue de sécurité 2026-12-01, faille C2 — CRITIQUE).
--
-- Problème : les fonctions SECURITY DEFINER réservées au coordonnateur
-- (sql/003, 016, 018, 026, 028) se protègent par
--     IF (SELECT role FROM public.users WHERE id = auth.uid()) != 'coordonnateur'
-- Pour un appel ANONYME (clé anon publique, présente dans le JavaScript du
-- site) ou pour un compte Supabase sans fiche staff, auth.uid() ne correspond
-- à aucune ligne : le SELECT vaut NULL, `NULL != 'coordonnateur'` vaut NULL
-- (pas TRUE) et le RAISE est SAUTÉ. Ces fonctions restaient en plus
-- exécutables par tout le monde (droit EXECUTE accordé à PUBLIC par défaut,
-- jamais retiré). Vérifié sur la base de test le 2026-12-01 avec la seule clé
-- anon : assigner_sites_superviseur s'exécute, enregistrer_paiement_atomique
-- répond (élève -1).
--
-- Conséquences possibles, SANS AUCUN COMPTE :
--   - valider_fin_annee : crée une année, SUPPRIME tous les élèves suspendus
--     et « sortants », change les classes, purge des journaux ;
--   - enregistrer_paiement_atomique : enregistre de faux paiements (élève
--     marqué « à jour », échappe à la suspension, caisse faussée) ;
--   - td.arbitrer_creneau / td.affecter_directement_creneau : valide n'importe
--     quel professeur sur n'importe quel créneau (rémunérations) ;
--   - assigner_sites_superviseur : change le périmètre d'un superviseur.
--
-- Correctif :
--   1. contrôle « le compte connecté EST un coordonnateur actif » (EXISTS,
--      jamais NULL) dans les 4 fonctions réservées au coordonnateur ;
--   2. droit d'exécution retiré à PUBLIC et anon pour ces 4 fonctions ;
--   3. enregistrer_paiement_atomique : appelée UNIQUEMENT par le serveur
--      (client service-role, après le contrôle de rôle de la Server Action)
--      -> exécutable par service_role seul.
--
-- Indépendante du code : À APPLIQUER IMMÉDIATEMENT, sur test puis prod,
-- sans attendre 034/035/036. Idempotente.
-- sql/034 (appliquée plus tard) redéfinit ces fonctions avec le même contrôle
-- corrigé (plus la garde 2FA) : aucun retour arrière. Les droits accordés ici
-- sont conservés par CREATE OR REPLACE.
-- ============================================================================

-- 0. Contrôle de rôle sans piège NULL -------------------------------------
CREATE OR REPLACE FUNCTION public.est_coordonnateur_actif()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users
    WHERE id = auth.uid() AND role = 'coordonnateur' AND actif = true
  );
$$;

REVOKE EXECUTE ON FUNCTION public.est_coordonnateur_actif() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.est_coordonnateur_actif() TO authenticated, service_role;

-- 1. assigner_sites_superviseur (public)
CREATE OR REPLACE FUNCTION public.assigner_sites_superviseur(
  p_user_id uuid,
  p_site_ids integer[]
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT public.est_coordonnateur_actif() THEN
    RAISE EXCEPTION 'Non autorisé : réservé au coordonnateur';
  END IF;

  DELETE FROM public.user_sites WHERE user_id = p_user_id;
  INSERT INTO public.user_sites (user_id, site_id)
  SELECT p_user_id, unnest(p_site_ids);
END;
$$;

-- 2. valider_fin_annee (public)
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

-- 3. td.arbitrer_creneau
CREATE OR REPLACE FUNCTION td.arbitrer_creneau(
  p_creneau_id integer,
  p_professeur_id integer
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = td, public, pg_temp
AS $$
BEGIN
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

-- 4. td.affecter_directement_creneau
CREATE OR REPLACE FUNCTION td.affecter_directement_creneau(
  p_creneau_id integer,
  p_professeur_id integer
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = td, public, pg_temp
AS $$
BEGIN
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

-- 5. Droits d'exécution ----------------------------------------------------
REVOKE EXECUTE ON FUNCTION public.assigner_sites_superviseur(uuid, integer[]) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.assigner_sites_superviseur(uuid, integer[]) TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.valider_fin_annee(text, date, date) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.valider_fin_annee(text, date, date) TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION td.arbitrer_creneau(integer, integer) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION td.arbitrer_creneau(integer, integer) TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION td.affecter_directement_creneau(integer, integer) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION td.affecter_directement_creneau(integer, integer) TO authenticated, service_role;

-- 6. enregistrer_paiement_atomique : serveur uniquement --------------------
REVOKE EXECUTE ON FUNCTION public.enregistrer_paiement_atomique(integer, text, numeric, date, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.enregistrer_paiement_atomique(integer, text, numeric, date, text, uuid) TO service_role;

-- Vérifications après application :
--   select p.oid::regprocedure, r.rolname
--   from pg_proc p cross join (values ('anon'), ('authenticated'), ('service_role')) r(rolname)
--   where p.proname in ('assigner_sites_superviseur','valider_fin_annee','arbitrer_creneau',
--                       'affecter_directement_creneau','enregistrer_paiement_atomique')
--     and has_function_privilege(r.rolname, p.oid, 'EXECUTE')
--   order by 1, 2;
--   (attendu : jamais anon ; enregistrer_paiement_atomique -> service_role seul)
