"use server";

import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { getUserScope, siteInScope } from "@/lib/auth-scope";
import { messageErreurPublic } from "@/lib/erreurs";

/** Pas de policy UPDATE sur `notifications` (lecture seule côté RLS, §5.8) — service role nécessaire, scope revérifié ici. */
export async function marquerNotificationLue(id: number): Promise<{ error?: string }> {
  const scope = await getUserScope(await createClient());
  const supabaseAdmin = createServiceRoleClient();

  const { data: notif } = await supabaseAdmin
    .from("notifications")
    .select("site_id, roles_cibles")
    .eq("id", id)
    .maybeSingle();
  if (!notif) return { error: "Notification introuvable" };
  if (!siteInScope(scope, notif.site_id)) return { error: "Non autorisé" };
  if (notif.roles_cibles && !notif.roles_cibles.includes(scope.role)) return { error: "Non autorisé" };

  const { error } = await supabaseAdmin.from("notifications").update({ lu: true }).eq("id", id);
  if (error) return { error: messageErreurPublic(error, "notifications.marquerNotificationLue") };
  return {};
}

export async function marquerToutesNotificationsLues(ids: number[]): Promise<{ error?: string }> {
  if (ids.length === 0) return {};
  const scope = await getUserScope(await createClient());
  const supabaseAdmin = createServiceRoleClient();

  const { data: notifs } = await supabaseAdmin
    .from("notifications")
    .select("id, site_id, roles_cibles")
    .in("id", ids);
  const idsAutorises = (notifs ?? [])
    .filter((n) => siteInScope(scope, n.site_id) && (!n.roles_cibles || n.roles_cibles.includes(scope.role)))
    .map((n) => n.id);
  if (idsAutorises.length === 0) return {};

  const { error } = await supabaseAdmin.from("notifications").update({ lu: true }).in("id", idsAutorises);
  if (error) return { error: messageErreurPublic(error, "notifications.marquerToutesNotificationsLues") };
  return {};
}
