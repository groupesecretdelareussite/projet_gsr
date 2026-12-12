-- ============================================================================
-- Migration 035 : vérification du numéro du parent (audit sécurité 2026-11-30,
-- faille E2).
--
-- Le matricule d'un élève (imprimé sur les quittances) suffisait pour créer le
-- compte parent : n'importe qui le connaissant pouvait voir les paiements et
-- présences d'un mineur et bloquer le vrai parent. Désormais :
--   - création de compte : matricule + numéro de téléphone enregistré par
--     l'école (contact parent 1, à défaut contact parent 2) ;
--   - comptes déjà existants : on ne peut pas savoir s'ils ont été créés par
--     le vrai parent → chacun confirme une fois ce numéro à sa prochaine
--     connexion avant d'accéder au tableau de bord.
--
-- telephone_verifie = false pour tous les comptes existants (à vérifier),
-- true pour les comptes créés avec le nouveau formulaire.
--
-- ORDRE D'APPLICATION : AVANT le déploiement du code de la même correction
-- (le nouveau code lit cette colonne ; l'ancien code l'ignore sans erreur).
-- À appliquer sur les deux instances (test puis production). Idempotent.
-- ============================================================================

alter table public.comptes_parents
  add column if not exists telephone_verifie boolean not null default false;

comment on column public.comptes_parents.telephone_verifie is
  'Le parent a prouvé connaître le numéro enregistré par l''école (création de compte ou vérification unique à la connexion).';
