import { describe, it, expect, vi, beforeEach } from "vitest";
import type { UserScope } from "@/lib/auth-scope";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createServiceRoleClient: vi.fn() }));
vi.mock("@/lib/auth-scope", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth-scope")>("@/lib/auth-scope");
  return { ...actual, getUserScope: vi.fn() };
});
vi.mock("@/lib/reinscription", async () => {
  const actual = await vi.importActual<typeof import("@/lib/reinscription")>("@/lib/reinscription");
  return { ...actual, estVenuDansLeMois: vi.fn() };
});

import { getUserScope } from "@/lib/auth-scope";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { estVenuDansLeMois, peutDispenserPenalite, PENALITE_REINSCRIPTION_MONTANT } from "@/lib/reinscription";
import { reinscrireEleve } from "./eleves";

interface Ecriture {
  table: string;
  op: "insert" | "update" | "delete";
  row?: Record<string, unknown>;
}

function makeScope(overrides: Partial<UserScope>): UserScope {
  return {
    userId: "u1",
    username: "agent1",
    role: "coordonnateur",
    siteId: null,
    siteIds: [],
    isGlobal: true,
    ...overrides,
  };
}

/**
 * Client service role factice : chaque `.single()` renvoie la ligne prévue
 * pour la table, et toute écriture est consignée dans `ecritures`.
 * Suspension pour défaut de paiement avec montant dû, élève venu dans le
 * mois → le montant dû part dans `paiements` (cas où le bug se voyait).
 */
function makeAdminClient(ecritures: Ecriture[]) {
  const lignes: Record<string, unknown> = {
    eleves: {
      id: 10,
      statut: "suspendu",
      nom: "TRAORE",
      prenoms: "Fatou",
      matricule: "Y10245678",
      classes: { site_id: 1, nom_classe: "3ème B" },
    },
    eleves_suspendus: {
      raison: "defaut_paiement",
      montant_du: 15000,
      mois_souscription: "Novembre",
      annee_scolaire_id: 1,
    },
    annees_scolaires: { date_debut: "2026-10-01" },
  };

  return {
    from: vi.fn((table: string) => {
      const builder: Record<string, unknown> = {
        select: () => builder,
        eq: () => builder,
        single: () => Promise.resolve({ data: lignes[table] ?? null, error: null }),
        insert: (row: Record<string, unknown>) => {
          ecritures.push({ table, op: "insert", row });
          return Promise.resolve({ error: null });
        },
        update: (row: Record<string, unknown>) => {
          ecritures.push({ table, op: "update", row });
          return builder;
        },
        delete: () => {
          ecritures.push({ table, op: "delete" });
          return builder;
        },
        then: (resolve: (v: { error: null }) => unknown) => resolve({ error: null }),
      };
      return builder;
    }),
  };
}

const INPUT = { modePaiement: "Presentiel" as const, datePaiement: "2026-12-05" };

describe("peutDispenserPenalite", () => {
  it("autorise le coordonnateur et le comptable uniquement", () => {
    expect(peutDispenserPenalite("coordonnateur")).toBe(true);
    expect(peutDispenserPenalite("comptable")).toBe(true);
    expect(peutDispenserPenalite("superviseur")).toBe(false);
    expect(peutDispenserPenalite("chef_site")).toBe(false);
    expect(peutDispenserPenalite("secretaire")).toBe(false);
  });
});

describe("reinscrireEleve — dispense de pénalité", () => {
  let ecritures: Ecriture[];

  beforeEach(() => {
    vi.clearAllMocks();
    ecritures = [];
    vi.mocked(createClient).mockResolvedValue({} as never);
    vi.mocked(createServiceRoleClient).mockReturnValue(makeAdminClient(ecritures) as never);
    vi.mocked(estVenuDansLeMois).mockResolvedValue(true);
  });

  it("refuse la dispense au superviseur SANS rien écrire en base", async () => {
    vi.mocked(getUserScope).mockResolvedValue(makeScope({ role: "superviseur", isGlobal: false, siteIds: [1] }));

    const res = await reinscrireEleve(10, { ...INPUT, dispensePenalite: true });

    expect(res.error).toMatch(/coordonnateur et le comptable/);
    expect(ecritures).toEqual([]);
  });

  it.each(["coordonnateur", "comptable"] as const)(
    "accepte la dispense pour le rôle %s : pas de pénalité, nom de l'agent dans la notification",
    async (role) => {
      vi.mocked(getUserScope).mockResolvedValue(makeScope({ role, username: `${role}1` }));

      const res = await reinscrireEleve(10, { ...INPUT, dispensePenalite: true });

      expect(res.error).toBeUndefined();
      expect(res.penalite).toBe(0);
      expect(ecritures.some((e) => e.table === "penalites_reinscription")).toBe(false);
      expect(ecritures).toContainEqual({ table: "eleves", op: "update", row: { statut: "actif" } });

      const notif = ecritures.find((e) => e.table === "notifications");
      expect(notif?.row?.contenu).toContain(`(dispense de pénalité accordée par ${role}1)`);
    }
  );

  it("sans dispense, encaisse la pénalité de 500 F et ne mentionne aucune dispense", async () => {
    vi.mocked(getUserScope).mockResolvedValue(makeScope({ role: "comptable", username: "compta1" }));

    const res = await reinscrireEleve(10, INPUT);

    expect(res.error).toBeUndefined();
    expect(res.penalite).toBe(PENALITE_REINSCRIPTION_MONTANT);
    const penalite = ecritures.find((e) => e.table === "penalites_reinscription");
    expect(penalite?.row?.montant).toBe(PENALITE_REINSCRIPTION_MONTANT);

    const notif = ecritures.find((e) => e.table === "notifications");
    expect(notif?.row?.contenu).not.toContain("dispense");
  });
});
