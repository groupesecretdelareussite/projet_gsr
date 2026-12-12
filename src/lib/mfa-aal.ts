import type { SupabaseClient, User } from "@supabase/supabase-js";

/**
 * Niveau d'assurance (AAL) d'une session staff — source de vérité unique de la
 * double authentification (audit sécurité 2026-11-30, faille E1).
 *
 *   - AAL1 : mot de passe seul.
 *   - AAL2 : mot de passe + code TOTP vérifié par Supabase.
 *
 * Le niveau est porté par le jeton d'accès (claim `aal`, signé par Supabase).
 * La liste des facteurs 2FA vient de `auth.getUser()` (réponse du serveur
 * Supabase) — JAMAIS de `session.user` lu dans le cookie, que le navigateur
 * peut modifier (c'est ce que fait `mfa.getAuthenticatorAssuranceLevel()`
 * appelé sans argument : ne pas l'utiliser comme contrôle de sécurité).
 *
 * Le cookie d'activité `gsr_admin_activite` ne sert QUE au délai
 * d'inactivité : il ne prouve rien sur la 2FA.
 */

/** Drapeau posé dans `app_metadata` (modifiable uniquement par le service role) après connexion par code de secours. */
export const DRAPEAU_REACTIVER_2FA = "doit_reactiver_2fa";

export interface Etat2FA {
  /** Niveau de la session courante (`aal1`, `aal2`, ou null si illisible). */
  aal: string | null;
  /** Méthodes d'authentification de la session (`password`, `totp`, `recovery`, `otp`…). */
  methodes: string[];
  /** Le compte a au moins un facteur TOTP vérifié. */
  a2FAActive: boolean;
  /** Le compte a une 2FA active mais la session n'est pas encore en AAL2 : accès refusé. */
  verificationRequise: boolean;
}

interface ClaimsSession {
  aal: string | null;
  methodes: string[];
}

/** Lit les claims `aal` et `amr` d'un jeton d'accès Supabase (déjà validé par `getUser()`). */
export function lireClaimsSession(accessToken: string | null | undefined): ClaimsSession {
  if (!accessToken) return { aal: null, methodes: [] };
  try {
    const segment = accessToken.split(".")[1];
    if (!segment) return { aal: null, methodes: [] };
    const base64 = segment.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(segment.length / 4) * 4, "=");
    const payload = JSON.parse(atob(base64)) as { aal?: unknown; amr?: unknown };
    const aal = typeof payload.aal === "string" ? payload.aal : null;
    const methodes = Array.isArray(payload.amr)
      ? payload.amr
          .map((m) => (typeof m === "string" ? m : (m as { method?: unknown })?.method))
          .filter((m): m is string => typeof m === "string")
      : [];
    return { aal, methodes };
  } catch {
    return { aal: null, methodes: [] };
  }
}

/** Calcul pur à partir de l'utilisateur renvoyé par `getUser()` et du jeton de la session. */
export function evaluerEtat2FA(user: Pick<User, "factors">, accessToken: string | null | undefined): Etat2FA {
  const a2FAActive = (user.factors ?? []).some((f) => f.status === "verified");
  const { aal, methodes } = lireClaimsSession(accessToken);
  return { aal, methodes, a2FAActive, verificationRequise: a2FAActive && aal !== "aal2" };
}

/**
 * État 2FA de la session courante. `user` DOIT provenir de
 * `supabase.auth.getUser()` (validé par le serveur Supabase) ; le jeton lu ici
 * est celui que `getUser()` vient de valider (même stockage de session).
 */
export async function etat2FASession(supabase: SupabaseClient, user: Pick<User, "factors">): Promise<Etat2FA> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return evaluerEtat2FA(user, session?.access_token);
}

/**
 * Après une connexion par code de secours, la 2FA a été supprimée : l'agent
 * doit la réactiver avant de poursuivre (redirection gérée par `proxy.ts`).
 */
export function doitReactiver2FA(user: Pick<User, "app_metadata" | "factors">): boolean {
  const aucunFacteurActif = !(user.factors ?? []).some((f) => f.status === "verified");
  return user.app_metadata?.[DRAPEAU_REACTIVER_2FA] === true && aucunFacteurActif;
}

/** Session ouverte par un lien e-mail de réinitialisation de mot de passe (preuve de possession de la boîte mail). */
export function estSessionDeRecuperation(etat: Etat2FA): boolean {
  return etat.methodes.includes("recovery") || etat.methodes.includes("otp");
}
