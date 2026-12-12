import { createServiceRoleClient } from "@/lib/supabase/admin";

/**
 * Calcul du solde d'un professeur TD — module serveur INTERNE.
 *
 * Audit sécurité 2026-11-30 (M1) : cette fonction était exportée d'un fichier
 * `"use server"` (`src/actions/td-paiements.ts`), donc enregistrée par
 * Next.js comme Server Action appelable depuis le navigateur, sans aucun
 * contrôle d'accès : n'importe quel identifiant de professeur donnait ses
 * gains et retraits. Ce module n'est PAS un fichier `"use server"` : la
 * fonction ne peut plus devenir un point d'entrée public. Elle reste
 * strictement côté serveur (elle importe le client service-role, lui-même
 * protégé par `server-only`). Les appelants vérifient la session du
 * professeur AVANT de l'appeler (page Gains, demanderRetraitProfTD).
 */

export interface SoldeProfesseurTD {
  totalGainsClotures: number;
  totalRetraitsPayes: number;
  montantEnAttente: number;
  soldeDisponible: number;
}

/**
 * Calcule le solde en temps réel d'un professeur :
 * Solde = Gains des séances clôturées - Retraits déjà payés - Demandes en cours de traitement.
 */
export async function recupererSoldeEtGainsProfesseur(
  professeurId: number
): Promise<SoldeProfesseurTD> {
  const supabaseAdmin = createServiceRoleClient();

  // 1. Récupérer toutes les séances validées du professeur dont la semaine est clôturée
  const { data: postulations } = await supabaseAdmin
    .schema("td")
    .from("postulations")
    .select("creneau_id, creneaux!inner(montant_prevu, semaines!inner(statut))")
    .eq("professeur_id", professeurId)
    .eq("statut_validation", "Valide")
    .eq("creneaux.semaines.statut", "cloturee");

  const totalGainsClotures = (postulations ?? []).reduce((sum, p) => {
    const creneau = p.creneaux as unknown as { montant_prevu: number } | null;
    return sum + Number(creneau?.montant_prevu ?? 0);
  }, 0);

  // 2. Récupérer l'historique des demandes de retrait du professeur
  const { data: demandes } = await supabaseAdmin
    .schema("td")
    .from("demandes_retrait")
    .select("montant_demande, statut")
    .eq("professeur_id", professeurId);

  let totalRetraitsPayes = 0;
  let montantEnAttente = 0;

  for (const d of demandes ?? []) {
    if (d.statut === "paye") {
      totalRetraitsPayes += Number(d.montant_demande);
    } else if (d.statut === "en_attente") {
      montantEnAttente += Number(d.montant_demande);
    }
  }

  const soldeDisponible = Math.max(0, totalGainsClotures - totalRetraitsPayes - montantEnAttente);

  return {
    totalGainsClotures,
    totalRetraitsPayes,
    montantEnAttente,
    soldeDisponible,
  };
}
