import { describe, it, expect } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { recupererCreneauxRemuneres, normaliserCreneauxRemuneres, totalRemunerations } from "./td-remunerations";
import { lireParLots } from "./lecture-par-lots";

/**
 * Faux client Supabase chaînable : enregistre chaque appel de méthode et
 * renvoie, au `.range(from, to)`, la tranche correspondante de `lignes`.
 */
function fauxClient(lignes: unknown[]) {
  const appels: [string, unknown[]][] = [];
  const builder: Record<string, unknown> = {};
  for (const m of ["schema", "from", "select", "eq", "gte", "lte", "order"]) {
    builder[m] = (...args: unknown[]) => {
      appels.push([m, args]);
      return builder;
    };
  }
  builder.range = (from: number, to: number) => {
    appels.push(["range", [from, to]]);
    return Promise.resolve({ data: lignes.slice(from, to + 1), error: null });
  };
  return { client: builder as unknown as SupabaseClient, appels };
}

function ligne(creneauId: number, professeurId: number, montant: number, dateTd = "2026-11-10") {
  return {
    creneau_id: creneauId,
    professeur_id: professeurId,
    creneaux: { id: creneauId, classe_id: 7, semaine_id: 3, date_td: dateTd, montant_prevu: montant },
  };
}

describe("lireParLots", () => {
  it("enchaîne les tranches jusqu'à un lot incomplet (plafond PostgREST)", async () => {
    const donnees = Array.from({ length: 2500 }, (_, i) => i);
    const tranches: [number, number][] = [];
    const res = await lireParLots<number>((from, to) => {
      tranches.push([from, to]);
      return Promise.resolve({ data: donnees.slice(from, to + 1), error: null });
    });
    expect(res).toHaveLength(2500);
    expect(tranches).toEqual([
      [0, 999],
      [1000, 1999],
      [2000, 2999],
    ]);
  });

  it("propage une erreur plutôt que de renvoyer un total partiel silencieux", async () => {
    await expect(
      lireParLots(() => Promise.resolve({ data: null, error: { message: "boom" } }))
    ).rejects.toThrow("boom");
  });
});

describe("recupererCreneauxRemuneres — règle « prof Valide + semaine clôturée »", () => {
  it("filtre sur la postulation Valide ET sur la semaine clôturée (pas sur statut_creneau)", async () => {
    const { client, appels } = fauxClient([ligne(1, 10, 5000)]);
    await recupererCreneauxRemuneres(client);

    expect(appels).toContainEqual(["schema", ["td"]]);
    expect(appels).toContainEqual(["from", ["postulations"]]);
    expect(appels).toContainEqual(["eq", ["statut_validation", "Valide"]]);
    expect(appels).toContainEqual(["eq", ["creneaux.semaines.statut", "cloturee"]]);
    // statut_creneau = 'cloture' est posé dès l'arbitrage ET sur les créneaux
    // vides à la clôture : il ne doit jamais servir de critère de paiement.
    expect(appels.some(([m, a]) => m === "eq" && a[0] === "statut_creneau")).toBe(false);
    const select = appels.find(([m]) => m === "select")?.[1][0] as string;
    expect(select).toContain("creneaux!inner(");
    expect(select).toContain("semaines!inner(statut)");
  });

  it("applique les bornes d'année sur date_td et le filtre semaine", async () => {
    const { client, appels } = fauxClient([]);
    await recupererCreneauxRemuneres(client, { dateDebut: "2026-10-01", dateFin: "2027-05-31", semaineId: 4 });
    expect(appels).toContainEqual(["gte", ["creneaux.date_td", "2026-10-01"]]);
    expect(appels).toContainEqual(["lte", ["creneaux.date_td", "2027-05-31"]]);
    expect(appels).toContainEqual(["eq", ["creneaux.semaine_id", 4]]);
  });

  it("lit au-delà de 1 000 lignes (pagination)", async () => {
    const lignes = Array.from({ length: 1500 }, (_, i) => ligne(i + 1, 10, 1000));
    const { client } = fauxClient(lignes);
    const res = await recupererCreneauxRemuneres(client);
    expect(res).toHaveLength(1500);
    expect(totalRemunerations(res)).toBe(1_500_000);
  });
});

describe("normaliserCreneauxRemuneres", () => {
  it("convertit les montants et ne paie jamais deux fois le même créneau", () => {
    const res = normaliserCreneauxRemuneres([ligne(1, 10, 5000), ligne(1, 11, 5000), ligne(2, 10, 3000)]);
    expect(res).toHaveLength(2);
    expect(res[0]).toEqual({ creneauId: 1, professeurId: 10, classeId: 7, semaineId: 3, dateTd: "2026-11-10", montant: 5000 });
    expect(totalRemunerations(res)).toBe(8000);
  });

  it("ignore une ligne sans créneau joint", () => {
    expect(normaliserCreneauxRemuneres([{ creneau_id: 9, professeur_id: 1, creneaux: null }])).toEqual([]);
  });
});
