/**
 * Audit sécurité 2026-11-30 (F2) — messages d'erreur renvoyés au navigateur.
 *
 * Les messages bruts de PostgreSQL / Supabase (« duplicate key value violates
 * unique constraint "comptes_parents_matricule_key" », « new row violates
 * row-level security policy for table "notes" »…) révèlent les noms internes
 * de la base (tables, colonnes, contraintes, politiques) et sont
 * incompréhensibles pour les utilisateurs. Toute erreur technique renvoyée au
 * client passe donc par `messageErreurPublic`, qui :
 *   - conserve les messages MÉTIER écrits par nous en SQL (`RAISE EXCEPTION`,
 *     code P0001 — ex. « Ce professeur est déjà validé sur un créneau qui
 *     chevauche celui-ci. ») et les erreurs levées par notre propre code
 *     (`throw new Error("Non autorisé")`) ;
 *   - traduit les erreurs connues (doublon, référence, droits, mot de passe…)
 *     en un message français neutre ;
 *   - remplace tout le reste par un message générique ;
 *   - écrit le détail complet dans les journaux serveur (Vercel), jamais
 *     dans la réponse.
 *
 * `src/actions/erreurs-publiques.test.ts` échoue si un `error.message` brut
 * est de nouveau renvoyé par une Server Action ou une route API.
 */

export const MESSAGE_ERREUR_TECHNIQUE =
  "Une erreur technique est survenue. Réessayez ou contactez l'administrateur.";

/** Codes PostgreSQL (SQLSTATE) et PostgREST. */
const MESSAGES_POSTGRES: Record<string, string> = {
  "23505": "Cet élément existe déjà (doublon).",
  "23503": "Opération impossible : cet élément est lié à d'autres données, ou une donnée qu'il référence n'existe plus.",
  "23502": "Une information obligatoire est manquante.",
  "23514": "Une valeur saisie n'est pas acceptée.",
  "22P02": "Une valeur saisie n'est pas acceptée.",
  "22001": "Une valeur saisie est trop longue.",
  "22003": "Une valeur saisie est hors limites.",
  "22007": "Une date saisie n'est pas valide.",
  "22008": "Une date saisie n'est pas valide.",
  "42501": "Action non autorisée.",
  PGRST116: "Élément introuvable.",
  PGRST301: "Action non autorisée.",
};

/** Codes d'erreur Supabase Auth (`AuthError.code`). */
const MESSAGES_AUTH: Record<string, string> = {
  weak_password: "Mot de passe trop faible : choisissez-en un plus long et plus varié.",
  same_password: "Le nouveau mot de passe doit être différent de l'ancien.",
  email_exists: "Cette adresse e-mail est déjà utilisée.",
  user_already_exists: "Cette adresse e-mail est déjà utilisée.",
  email_address_invalid: "Adresse e-mail invalide.",
  over_request_rate_limit: "Trop de tentatives. Réessayez dans quelques minutes.",
  over_email_send_rate_limit: "Trop d'envois d'e-mails. Réessayez dans quelques minutes.",
  mfa_verification_failed: "Code invalide.",
  mfa_factor_not_found: "Double authentification introuvable : réactivez-la depuis Mon compte.",
  user_not_found: "Compte introuvable.",
};

type ErreurInspectee = {
  message?: unknown;
  code?: unknown;
  name?: unknown;
  status?: unknown;
  statusCode?: unknown;
  __isAuthError?: unknown;
  __isStorageError?: unknown;
};

function messageDe(err: ErreurInspectee): string {
  return typeof err.message === "string" ? err.message : "";
}

/**
 * Erreur levée par notre propre code (`throw new Error("Non autorisé")`) :
 * un `Error` simple, sans code, ni Supabase ni réseau.
 */
function estErreurApplicative(err: unknown): err is Error {
  return err instanceof Error && err.name === "Error" && !("code" in err) && err.message.length > 0;
}

function traduire(err: unknown): string | null {
  if (err === null || err === undefined) return null;
  if (estErreurApplicative(err)) return err.message;
  if (typeof err !== "object") return null;

  const e = err as ErreurInspectee;
  const code = typeof e.code === "string" ? e.code : "";

  // Messages métier de nos fonctions et déclencheurs SQL (RAISE EXCEPTION).
  if (code === "P0001" && messageDe(e)) return messageDe(e);

  if (e.__isAuthError) return MESSAGES_AUTH[code] ?? null;

  if (e.__isStorageError) {
    const statut = String(e.statusCode ?? e.status ?? "");
    if (statut === "413") return "Fichier trop volumineux.";
    if (statut === "409") return "Un fichier portant ce nom existe déjà.";
    return null;
  }

  return MESSAGES_POSTGRES[code] ?? null;
}

/**
 * Message à renvoyer au navigateur pour une erreur technique.
 *
 * @param err      l'erreur brute (PostgrestError, AuthError, StorageError, Error…)
 * @param contexte étiquette pour les journaux serveur (ex. "paiements.enregistrer")
 * @param repli    message de repli si l'erreur n'est pas reconnue
 *                 (par défaut : MESSAGE_ERREUR_TECHNIQUE)
 */
export function messageErreurPublic(
  err: unknown,
  contexte: string,
  repli: string = MESSAGE_ERREUR_TECHNIQUE
): string {
  const traduit = traduire(err);
  // Messages métier et erreurs applicatives : comportement attendu, pas de bruit.
  if (traduit === null || !estMessageAttendu(err)) {
    console.error(`[${contexte}]`, err);
  }
  return traduit ?? repli;
}

function estMessageAttendu(err: unknown): boolean {
  if (estErreurApplicative(err)) return true;
  return typeof err === "object" && err !== null && (err as ErreurInspectee).code === "P0001";
}
