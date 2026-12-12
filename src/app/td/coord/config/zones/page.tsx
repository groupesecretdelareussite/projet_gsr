import { createServiceRoleClient } from "@/lib/supabase/admin";
import { EntiteSimpleTD } from "@/components/td/EntiteSimpleTD";
import { creerZoneTD, modifierZoneTD, supprimerZoneTD } from "@/actions/td-config";
import { exigerCoordonnateurTD } from "@/lib/td-coord-guard";

export default async function ZonesTDPage() {
  // Audit sécurité 2026-11-30 (E3) : garde AVANT toute lecture (le layout ne protège pas les données).
  if (!(await exigerCoordonnateurTD())) return null;
  const supabaseAdmin = createServiceRoleClient();
  const { data } = await supabaseAdmin.schema("td").from("zones").select("id, nom_zone").order("nom_zone");
  const rows = (data ?? []).map((z) => ({ id: z.id, nom: z.nom_zone }));

  return (
    <EntiteSimpleTD
      titre="Zone"
      titrePage="Zones"
      colonneLabel="Nom de la zone"
      rows={rows}
      onCreer={creerZoneTD}
      onModifier={modifierZoneTD}
      onSupprimer={supprimerZoneTD}
    />
  );
}
