import { cache } from "@/lib/react-cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { UserRole } from "@/lib/constants";
import { etat2FASession } from "@/lib/mfa-aal";

export interface UserScope {
  userId: string;
  username: string;
  role: UserRole;
  siteId: number | null; // chef_site / secretaire uniquement
  siteIds: number[]; // superviseur uniquement
  isGlobal: boolean;
}

/**
 * §5.4 GSR_ARCHITECTURE.md — chaque Server Action sensible commence par cet
 * appel avant toute lecture/écriture. Mémoïsé par requête (React `cache()`) :
 * `admin/layout.tsx` et chaque `page.tsx` l'appellent tous les deux à chaque
 * navigation — sans ce cache (combiné à celui de `createClient()`), c'est
 * 2x `auth.getUser()` + 2x SELECT `users` en double sur chaque clic.
 */
export const getUserScope = cache(async function getUserScope(supabase: SupabaseClient): Promise<UserScope> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Non authentifié");

  // Audit sécurité 2026-11-30 (E1) : un compte avec 2FA active n'a accès à
  // rien tant que la session n'est pas en AAL2 (code TOTP vérifié par
  // Supabase). Vérifié ici, point de passage de toutes les pages, Server
  // Actions et routes API — pas sur le cookie d'activité, falsifiable.
  if ((await etat2FASession(supabase, user)).verificationRequise) {
    throw new Error("Double authentification requise");
  }

  const { data: profile } = await supabase
    .from("users")
    .select("username, role, site_id, actif")
    .eq("id", user.id)
    .single();

  if (!profile?.actif) throw new Error("Compte désactivé");

  let siteIds: number[] = [];

  if (profile.role === "superviseur") {
    const { data: sites } = await supabase
      .from("user_sites")
      .select("site_id")
      .eq("user_id", user.id);
    siteIds = sites?.map((s) => s.site_id) ?? [];
  } else if ((profile.role === "chef_site" || profile.role === "secretaire") && profile.site_id) {
    siteIds = [profile.site_id];
  }

  return {
    userId: user.id,
    username: profile.username,
    role: profile.role as UserRole,
    siteId: profile.site_id ?? null,
    siteIds,
    isGlobal: ["coordonnateur", "comptable"].includes(profile.role),
  };
});

/** Un site donné est-il dans le périmètre autorisé de ce scope ? */
export function siteInScope(scope: UserScope, siteId: number): boolean {
  return scope.isGlobal || scope.siteIds.includes(siteId) || scope.siteId === siteId;
}
