import { createServiceRoleClient } from "@/lib/supabase/admin";
import { EntiteSimpleTD } from "@/components/td/EntiteSimpleTD";
import { creerMatiereTD, modifierMatiereTD, supprimerMatiereTD } from "@/actions/td-config";
import { exigerCoordonnateurTD } from "@/lib/td-coord-guard";

export default async function MatieresTDPage() {
  // Audit sécurité 2026-11-30 (E3) : garde AVANT toute lecture (le layout ne protège pas les données).
  if (!(await exigerCoordonnateurTD())) return null;
  const supabaseAdmin = createServiceRoleClient();
  const { data } = await supabaseAdmin.schema("td").from("matieres_td").select("id, nom_matiere").order("nom_matiere");
  const rows = (data ?? []).map((m) => ({ id: m.id, nom: m.nom_matiere }));

  return (
    <EntiteSimpleTD
      titre="Matière TD"
      titrePage="Matières TD"
      colonneLabel="Nom de la matière"
      rows={rows}
      onCreer={creerMatiereTD}
      onModifier={modifierMatiereTD}
      onSupprimer={supprimerMatiereTD}
    />
  );
}
