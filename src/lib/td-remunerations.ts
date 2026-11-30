import type { SupabaseClient } from "@supabase/supabase-js";
import { lireParLots } from "@/lib/lecture-par-lots";

/**
 * Règle unique de rémunération TD (décision client 2026-11-30) :
 *
 *   Une séance est due au professeur — et sort de la Caisse courante pour
 *   alimenter la Caisse Prof — si et seulement si :
 *     1. un professeur est `Valide` sur le créneau, ET
 *     2. la SEMAINE du créneau est `cloturee`.
 *
 * `creneaux.statut_creneau = 'cloture'` ne suffit PAS : ce statut est posé dès
 * l'arbitrage (semaine pas encore terminée) ET par `cloturerSemaineTD` sur les
 * créneaux restés sans professeur. Un professeur absent ou qui se désiste est
 * retiré via « Libérer » (postulation `Retiree`) AVANT la clôture : il n'est
 * alors plus `Valide` et n'est pas compté.
 *
 * Le rattachement à un mois / une année scolaire se fait sur `date_td` (date de
 * la séance), pas sur la date de clôture de la semaine.
 */
export interface CreneauRemunere {
  creneauId: number;
  professeurId: number;
  classeId: number;
  semaineId: number;
  dateTd: string;
  montant: number;
}

export interface FiltreCreneauxRemuneres {
  /** Borne incluse sur `date_td` (YYYY-MM-DD). */
  dateDebut?: string;
  /** Borne incluse sur `date_td` (YYYY-MM-DD). */
  dateFin?: string;
  semaineId?: number;
}

interface LigneBrute {
  creneau_id: number;
  professeur_id: number;
  creneaux: {
    id: number;
    classe_id: number;
    semaine_id: number;
    date_td: string;
    montant_prevu: number;
  } | null;
}

/**
 * Lit les créneaux rémunérés (cf. règle ci-dessus). Jointure interne au seul
 * schéma `td` (postulations → creneaux → semaines), aucune jointure
 * cross-schéma. Lecture paginée (plafond PostgREST).
 */
export async function recupererCreneauxRemuneres(
  supabase: SupabaseClient,
  filtre: FiltreCreneauxRemuneres = {}
): Promise<CreneauRemunere[]> {
  const lignes = await lireParLots<LigneBrute>((from, to) => {
    let requete = supabase
      .schema("td")
      .from("postulations")
      .select("id, creneau_id, professeur_id, creneaux!inner(id, classe_id, semaine_id, date_td, montant_prevu, semaines!inner(statut))")
      .eq("statut_validation", "Valide")
      .eq("creneaux.semaines.statut", "cloturee");
    if (filtre.dateDebut) requete = requete.gte("creneaux.date_td", filtre.dateDebut);
    if (filtre.dateFin) requete = requete.lte("creneaux.date_td", filtre.dateFin);
    if (filtre.semaineId !== undefined) requete = requete.eq("creneaux.semaine_id", filtre.semaineId);
    return requete.order("id").range(from, to) as unknown as PromiseLike<{
      data: LigneBrute[] | null;
      error: { message: string } | null;
    }>;
  });

  return normaliserCreneauxRemuneres(lignes);
}

/**
 * Convertit les lignes brutes en `CreneauRemunere`. Dédoublonne par créneau par
 * sécurité (l'arbitrage n'admet qu'un seul `Valide` par créneau, mais une
 * incohérence en base ne doit jamais faire payer deux fois la même séance).
 */
export function normaliserCreneauxRemuneres(lignes: LigneBrute[]): CreneauRemunere[] {
  const parCreneau = new Map<number, CreneauRemunere>();
  for (const l of lignes) {
    const c = l.creneaux;
    if (!c || parCreneau.has(c.id)) continue;
    parCreneau.set(c.id, {
      creneauId: c.id,
      professeurId: l.professeur_id,
      classeId: c.classe_id,
      semaineId: c.semaine_id,
      dateTd: c.date_td,
      montant: Number(c.montant_prevu ?? 0),
    });
  }
  return [...parCreneau.values()];
}

export function totalRemunerations(creneaux: CreneauRemunere[]): number {
  return creneaux.reduce((s, c) => s + c.montant, 0);
}
