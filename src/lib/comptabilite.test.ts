import { describe, it, expect } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { calculerCaisses, chargerDonneesComptables, retraitDansAnnee, type DonneesComptables } from "./comptabilite";

/** Faux client : chaque `from(table)` renvoie `tables[table]` et enregistre ses filtres. */
function fauxClient(tables: Record<string, unknown[]>) {
  const filtres: Record<string, [string, unknown[]][]> = {};
  const client = {
    schema: () => client,
    from: (table: string) => {
      filtres[table] = [];
      const b: Record<string, unknown> = {};
      for (const m of ["select", "eq", "gte", "lte", "order"]) {
        b[m] = (...args: unknown[]) => {
          filtres[table].push([m, args]);
          return b;
        };
      }
      b.range = (from: number, to: number) => Promise.resolve({ data: (tables[table] ?? []).slice(from, to + 1), error: null });
      return b;
    },
  };
  return { client: client as unknown as SupabaseClient, filtres };
}

const annee = { id: 1, date_debut: "2026-10-01", date_fin: "2027-05-31" };

function donnees(partiel: Partial<DonneesComptables> = {}): DonneesComptables {
  return {
    paiements: [],
    penalites: [],
    depenses: [],
    recompenses: [],
    creneauxRemuneres: [],
    retraitsPayes: [],
    ...partiel,
  };
}

function creneau(montant: number) {
  return { creneauId: montant, professeurId: 1, classeId: 1, semaineId: 1, dateTd: "2026-11-10", montant };
}

describe("calculerCaisses — Caisse courante & Caisse Prof", () => {
  it("Caisse courante = entrées − (rémunérations dues + dépenses annexes + récompenses)", () => {
    const c = calculerCaisses(
      donnees({
        paiements: [
          { montant_paye: 20000, mois_souscription: "Octobre" },
          { montant_paye: 15000, mois_souscription: "Novembre" },
        ],
        penalites: [{ montant: 500, date_paiement: "2026-11-02" }],
        creneauxRemuneres: [creneau(5000), creneau(3000)],
        depenses: [
          { id: 1, categorie_id: 1, libelle: "Craie", montant: 2000, date_depense: "2026-11-03", categories_depenses: { nom: "Fournitures" } },
        ],
        recompenses: [{ montant: 500, mois: "Novembre" }],
      })
    );
    expect(c.totalEntrees).toBe(35500);
    expect(c.totalRemunerations).toBe(8000);
    expect(c.totalSortiesEngagees).toBe(10500);
    expect(c.caisseCourante).toBe(25000);
  });

  it("Caisse Prof = rémunérations dues − retraits payés ; un retrait payé ne touche pas la Caisse courante", () => {
    const sansRetrait = calculerCaisses(donnees({ creneauxRemuneres: [creneau(10000)] }));
    const avecRetrait = calculerCaisses(
      donnees({
        creneauxRemuneres: [creneau(10000)],
        retraitsPayes: [{ montant_demande: 6000, date_paiement: "2026-11-29T10:00:00+00:00", date_demande: "2026-11-28T09:00:00+00:00" }],
      })
    );
    expect(sansRetrait.caisseProf).toBe(10000);
    expect(avecRetrait.caisseProf).toBe(4000);
    expect(avecRetrait.totalRetraitsPayes).toBe(6000);
    expect(avecRetrait.caisseCourante).toBe(sansRetrait.caisseCourante);
  });

  it("aucune séance rémunérée (semaine non clôturée / créneau vide / prof libéré) → aucune sortie TD", () => {
    // Ces cas sont exclus en amont par recupererCreneauxRemuneres : la liste reçue est vide.
    const c = calculerCaisses(donnees({ paiements: [{ montant_paye: 1000, mois_souscription: "Octobre" }] }));
    expect(c.totalRemunerations).toBe(0);
    expect(c.caisseProf).toBe(0);
    expect(c.caisseCourante).toBe(1000);
  });
});

describe("retraitDansAnnee", () => {
  it("impute un retrait à l'année de sa date de paiement", () => {
    expect(retraitDansAnnee({ montant_demande: 5000, date_paiement: "2026-10-01T08:00:00+00:00", date_demande: null }, annee)).toBe(true);
    expect(retraitDansAnnee({ montant_demande: 5000, date_paiement: "2027-05-31T22:00:00+00:00", date_demande: null }, annee)).toBe(true);
    expect(retraitDansAnnee({ montant_demande: 5000, date_paiement: "2027-06-01T08:00:00+00:00", date_demande: null }, annee)).toBe(false);
  });

  it("se rabat sur la date de demande, et n'impute plus un retrait sans date à toutes les années", () => {
    expect(retraitDansAnnee({ montant_demande: 5000, date_paiement: null, date_demande: "2026-12-28T08:00:00+00:00" }, annee)).toBe(true);
    expect(retraitDansAnnee({ montant_demande: 5000, date_paiement: null, date_demande: null }, annee)).toBe(false);
  });
});

describe("chargerDonneesComptables — bilan annuel vs cumul des caisses", () => {
  const retraits = [
    { montant_demande: 10000, date_paiement: "2026-06-28T10:00:00+00:00", date_demande: null }, // entre deux années
    { montant_demande: 5000, date_paiement: "2026-11-29T10:00:00+00:00", date_demande: null },
  ];

  it("avec une année : filtre chaque table sur l'année et les retraits sur leur date", async () => {
    const { client, filtres } = fauxClient({ demandes_retrait: retraits });
    const d = await chargerDonneesComptables(client, annee);
    for (const t of ["paiements", "penalites_reinscription", "depenses_annexes", "recompenses"]) {
      expect(filtres[t]).toContainEqual(["eq", ["annee_scolaire_id", 1]]);
    }
    expect(filtres.postulations).toContainEqual(["gte", ["creneaux.date_td", "2026-10-01"]]);
    expect(d.retraitsPayes).toHaveLength(1);
  });

  it("sans année (caisses) : aucun filtre d'année, tous les retraits — rien ne se perd entre deux années", async () => {
    const { client, filtres } = fauxClient({
      paiements: [
        { montant_paye: 100000, mois_souscription: "Mai" },
        { montant_paye: 30000, mois_souscription: "Octobre" },
      ],
      demandes_retrait: retraits,
    });
    const d = await chargerDonneesComptables(client);
    for (const t of ["paiements", "penalites_reinscription", "depenses_annexes", "recompenses"]) {
      expect(filtres[t].some(([m, a]) => m === "eq" && a[0] === "annee_scolaire_id")).toBe(false);
    }
    expect(filtres.postulations.some(([m]) => m === "gte" || m === "lte")).toBe(false);
    expect(d.retraitsPayes).toHaveLength(2);
    expect(calculerCaisses(d).caisseCourante).toBe(130000);
    expect(calculerCaisses(d).totalRetraitsPayes).toBe(15000);
  });
});
