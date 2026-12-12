import { createClient } from "@/lib/supabase/server";
import { getUserScope, type UserScope } from "@/lib/auth-scope";

/**
 * Garde d'accès des pages du Portail TD coordonnateur (audit sécurité
 * 2026-11-30, faille E3).
 *
 * Le layout `td/coord/layout.tsx` affiche « Non autorisé » aux autres rôles,
 * mais Next.js calcule le layout et la page EN PARALLÈLE : la page s'exécutait
 * quand même et ses données (lues avec le client service-role, sans RLS)
 * partaient dans le HTML — e-mails, téléphones et numéros MoMo des
 * professeurs lisibles dans le code source par n'importe quel staff connecté.
 *
 * Règle : CHAQUE page de `src/app/td/coord/` appelle cette garde en première
 * ligne, avant toute lecture, et ne rend rien (`return null`) si elle renvoie
 * null — le layout continue d'afficher son message. Vérifié par
 * `src/lib/td-coord-guard.test.ts`.
 *
 * Renvoie le scope du coordonnateur (session valide, 2FA validée si active,
 * rôle coordonnateur), sinon null.
 */
export async function exigerCoordonnateurTD(): Promise<UserScope | null> {
  try {
    const scope = await getUserScope(await createClient());
    return scope.role === "coordonnateur" ? scope : null;
  } catch {
    return null;
  }
}
