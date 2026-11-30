import type { SupabaseClient } from "@supabase/supabase-js";
import { lireParLots } from "@/lib/lecture-par-lots";
import { recupererCreneauxRemuneres, totalRemunerations, type CreneauRemunere } from "@/lib/td-remunerations";
import type { MoisScolaire } from "@/lib/constants";

/**
 * Comptabilité globale — source unique des chiffres affichés sur
 * `/admin/comptabilite` ET renvoyés par l'outil `get_bilan_comptable` de
 * l'agent IA (mêmes chiffres partout).
 *
 * Deux usages de `chargerDonneesComptables` (décision client 2026-11-30) :
 *  - avec une année : bilan de l'exercice (Synthèse, graphique, dépenses) ;
 *  - sans année : cumul depuis le début, toutes années confondues — base des
 *    deux CAISSES, qui sont une trésorerie et ne repartent donc jamais à zéro
 *    au changement d'année (l'argent restant d'une année reste disponible ;
 *    une séance due en fin d'année et payée l'année suivante, ou tombant entre
 *    deux années scolaires, est comptée une seule fois, comme dans le
 *    portefeuille du professeur).
 *
 * Doit être appelé avec le client service-role, APRÈS la garde de rôle
 * (coordonnateur / comptable) : la lecture de `td.*` est réservée au
 * coordonnateur par RLS, un comptable verrait sinon 0 F de rémunérations TD.
 */

export interface AnneeComptable {
  id: number;
  date_debut: string;
  date_fin: string;
}

export interface DepenseComptable {
  id: number;
  categorie_id: number;
  libelle: string;
  montant: number;
  date_depense: string;
  categories_depenses: { nom: string } | null;
}

export interface RetraitPayeComptable {
  montant_demande: number;
  date_paiement: string | null;
  date_demande: string | null;
}

export interface DonneesComptables {
  paiements: { montant_paye: number; mois_souscription: MoisScolaire }[];
  penalites: { montant: number; date_paiement: string }[];
  depenses: DepenseComptable[];
  recompenses: { montant: number; mois: string | null }[];
  creneauxRemuneres: CreneauRemunere[];
  /** Retraits MoMo payés aux professeurs (restreints à l'année si une année est demandée). */
  retraitsPayes: RetraitPayeComptable[];
}

export interface Caisses {
  totalEntrees: number;
  totalRemunerations: number;
  totalDepensesAnnexes: number;
  totalRecompenses: number;
  totalSortiesEngagees: number;
  totalRetraitsPayes: number;
  /** Entrées − (rémunérations dues + dépenses annexes + récompenses). */
  caisseCourante: number;
  /** Rémunérations dues − retraits déjà payés aux professeurs. */
  caisseProf: number;
}

type Reponse<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;

/**
 * Un retrait payé est imputé à l'année scolaire de sa date de paiement (à
 * défaut, de sa date de demande). Un retrait sans aucune date n'est imputé à
 * aucune année (auparavant : compté dans toutes).
 */
export function retraitDansAnnee(r: RetraitPayeComptable, annee: AnneeComptable): boolean {
  const date = r.date_paiement || r.date_demande;
  if (!date) return false;
  const jour = date.slice(0, 10);
  return jour >= annee.date_debut && jour <= annee.date_fin;
}

export async function chargerDonneesComptables(
  supabaseAdmin: SupabaseClient,
  annee?: AnneeComptable
): Promise<DonneesComptables> {
  // Filtre « année scolaire » appliqué uniquement si une année est demandée.
  // (Typage volontairement lâche : la généricité du query builder Supabase fait
  // exploser l'inférence TypeScript — TS2589.)
  const parAnnee = <Q,>(q: Q): Q =>
    annee ? ((q as unknown as { eq: (col: string, val: number) => unknown }).eq("annee_scolaire_id", annee.id) as Q) : q;

  const [paiements, penalites, depenses, recompenses, creneauxRemuneres, retraits] = await Promise.all([
    lireParLots<DonneesComptables["paiements"][number]>(
      (from, to) =>
        parAnnee(supabaseAdmin.from("paiements").select("montant_paye, mois_souscription"))
          .order("id")
          .range(from, to) as unknown as Reponse<DonneesComptables["paiements"][number]>
    ),
    lireParLots<DonneesComptables["penalites"][number]>(
      (from, to) =>
        parAnnee(supabaseAdmin.from("penalites_reinscription").select("montant, date_paiement"))
          .order("id")
          .range(from, to) as unknown as Reponse<DonneesComptables["penalites"][number]>
    ),
    lireParLots<DepenseComptable>(
      (from, to) =>
        parAnnee(
          supabaseAdmin
            .from("depenses_annexes")
            .select("id, categorie_id, libelle, montant, date_depense, categories_depenses(nom)")
        )
          .order("date_depense", { ascending: false })
          .order("id", { ascending: false })
          .range(from, to) as unknown as Reponse<DepenseComptable>
    ),
    lireParLots<DonneesComptables["recompenses"][number]>(
      (from, to) =>
        parAnnee(supabaseAdmin.from("recompenses").select("montant, mois"))
          .order("id")
          .range(from, to) as unknown as Reponse<DonneesComptables["recompenses"][number]>
    ),
    recupererCreneauxRemuneres(
      supabaseAdmin,
      annee ? { dateDebut: annee.date_debut, dateFin: annee.date_fin } : {}
    ),
    lireParLots<RetraitPayeComptable>(
      (from, to) =>
        supabaseAdmin
          .schema("td")
          .from("demandes_retrait")
          .select("montant_demande, date_paiement, date_demande")
          .eq("statut", "paye")
          .order("id")
          .range(from, to) as unknown as Reponse<RetraitPayeComptable>
    ),
  ]);

  return {
    paiements,
    penalites,
    depenses,
    recompenses,
    creneauxRemuneres,
    retraitsPayes: annee ? retraits.filter((r) => retraitDansAnnee(r, annee)) : retraits,
  };
}

/**
 * Calcul pur. Appliqué au cumul (`chargerDonneesComptables` sans année), il
 * donne les deux caisses ; appliqué à une année, son bilan.
 */
export function calculerCaisses(d: DonneesComptables): Caisses {
  const totalEntrees =
    d.paiements.reduce((s, p) => s + Number(p.montant_paye), 0) +
    d.penalites.reduce((s, p) => s + Number(p.montant), 0);
  const totalRemu = totalRemunerations(d.creneauxRemuneres);
  const totalDepensesAnnexes = d.depenses.reduce((s, x) => s + Number(x.montant), 0);
  const totalRecompenses = d.recompenses.reduce((s, r) => s + Number(r.montant), 0);
  const totalSortiesEngagees = totalRemu + totalDepensesAnnexes + totalRecompenses;
  const totalRetraitsPayes = d.retraitsPayes.reduce((s, r) => s + Number(r.montant_demande), 0);

  return {
    totalEntrees,
    totalRemunerations: totalRemu,
    totalDepensesAnnexes,
    totalRecompenses,
    totalSortiesEngagees,
    totalRetraitsPayes,
    caisseCourante: totalEntrees - totalSortiesEngagees,
    caisseProf: totalRemu - totalRetraitsPayes,
  };
}
