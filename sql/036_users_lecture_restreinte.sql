-- ============================================================================
-- Migration 036 : lecture de public.users restreinte (audit sécurité
-- 2026-11-30, faille M2).
--
-- Problème : la politique `users_lecture_staff` (sql/022) autorisait TOUT
-- compte Supabase connecté (`auth.role() = 'authenticated'`) à lire toutes
-- les lignes de public.users, e-mails compris. Or l'inscription publique
-- Supabase est ouverte par défaut : n'importe qui pouvait se créer un compte
-- via l'API (clé anon publique), puis lire la liste des comptes staff avec
-- leurs e-mails, et appeler resolve_staff_email(username) -> e-mail.
-- Besoin réel : afficher le NOM d'un agent (« Encaissé par » dans
-- l'historique des paiements, « Ajoutée par » dans la galerie admin).
--
--   1. La lecture des fiches des autres agents est réservée aux agents
--      ACTIFS (fonction de contrôle SECURITY DEFINER : une politique sur
--      public.users qui interrogerait public.users boucherait sur elle-même).
--   2. La colonne `email` n'est plus lisible via l'API (droits par colonne) :
--      id, username, role, site_id, actif restent lisibles — ce sont les
--      seules colonnes utilisées par les politiques RLS des autres tables et
--      par le code avec la session utilisateur. Le serveur (service_role)
--      garde un accès complet (connexion par nom d'utilisateur, etc.).
--   3. resolve_staff_email : plus utilisée nulle part (route mobile
--      désactivée, connexion web via service_role) -> plus exécutable par
--      les comptes connectés.
--
-- Complément OBLIGATOIRE hors SQL (tableau de bord Supabase, sur les deux
-- instances) : Authentication > Sign In / Providers > décocher « Allow new
-- users to sign up ». Les comptes staff sont créés par l'API d'administration
-- (non concernée par ce réglage).
--
-- Indépendante du code : applicable à tout moment. Idempotente.
-- Annulation : rejouer la politique de sql/022 et
--   grant select on public.users to authenticated;
--   grant execute on function public.resolve_staff_email(text) to authenticated;
-- ============================================================================

-- 1. Lecture réservée aux agents actifs ------------------------------------
CREATE OR REPLACE FUNCTION public.est_staff_actif()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (SELECT 1 FROM public.users WHERE id = auth.uid() AND actif = true);
$$;

REVOKE EXECUTE ON FUNCTION public.est_staff_actif() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.est_staff_actif() TO authenticated, service_role;

DROP POLICY IF EXISTS "users_lecture_staff" ON public.users;
CREATE POLICY "users_lecture_staff" ON public.users
  FOR SELECT TO authenticated
  USING ((SELECT public.est_staff_actif()));
-- users_lecture_soi_meme (sql/022) inchangée : chacun lit sa propre fiche
-- (nécessaire pour détecter un compte désactivé).

-- 2. Plus d'e-mail exposé par l'API ----------------------------------------
REVOKE SELECT ON public.users FROM anon, authenticated;
GRANT SELECT (id, username, role, site_id, actif) ON public.users TO authenticated;

-- 3. resolve_staff_email : réservée au serveur ------------------------------
REVOKE EXECUTE ON FUNCTION public.resolve_staff_email(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_staff_email(text) TO service_role;

-- Vérifications après application :
--   select policyname, qual from pg_policies where tablename = 'users';
--   select grantee, column_name from information_schema.column_privileges
--     where table_schema = 'public' and table_name = 'users' and grantee in ('anon','authenticated') order by 1, 2;
--   (attendu : authenticated -> actif, id, role, site_id, username ; aucune ligne pour anon ; jamais email)
