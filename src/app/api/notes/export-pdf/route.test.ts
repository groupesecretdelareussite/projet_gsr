import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

/**
 * Route /api/notes/export-pdf — contrôles d'accès et de filtres (Niveau 2,
 * sans réseau : Supabase simulé), plus un rendu PDF réel pour le cas normal.
 */

type Appel = { table: string; ops: [string, unknown[]][] };
const appels: Appel[] = [];
let donnees: Record<string, unknown> = {};

/** Constructeur de requête Supabase factice : chaque méthode est chaînable, le résultat dépend de la table. */
function requete(table: string) {
  const appel: Appel = { table, ops: [] };
  appels.push(appel);
  const resultat = (unique: boolean) => {
    const v = donnees[table];
    return { data: unique ? v ?? null : (v as unknown[]) ?? [], error: null };
  };
  const proxy: unknown = new Proxy(
    {},
    {
      get(_c, prop: string) {
        if (prop === "then") {
          const r = resultat(false);
          return (ok: (v: unknown) => unknown, ko: (e: unknown) => unknown) => Promise.resolve(r).then(ok, ko);
        }
        if (prop === "maybeSingle") return () => Promise.resolve(resultat(true));
        return (...args: unknown[]) => {
          appel.ops.push([prop, args]);
          return proxy;
        };
      },
    }
  );
  return proxy;
}

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn(async () => ({ from: (t: string) => requete(t) })) }));
vi.mock("@/lib/auth-scope", async (importOriginal) => {
  const reel = await importOriginal<typeof import("@/lib/auth-scope")>();
  return { ...reel, getUserScope: vi.fn() };
});

import { getUserScope } from "@/lib/auth-scope";
import { GET } from "./route";

const scope = (role: string, extra: Partial<{ siteId: number; siteIds: number[]; isGlobal: boolean }> = {}) => ({
  userId: "u1",
  username: "agent",
  role,
  siteId: null,
  siteIds: [],
  isGlobal: role === "coordonnateur" || role === "comptable",
  ...extra,
});

const appeler = (qs: string) => GET(new NextRequest(`http://localhost/api/notes/export-pdf?${qs}`));

function donneesClasse() {
  donnees = {
    sites: { id: 2, nom_site: "Jéricho" },
    classes: { id: 15, nom_classe: "Terminale D", site_id: 2 },
    annees_scolaires: { id: 7, libelle: "2026-2027" },
    eleves: [
      { id: 1, nom: "Kouassi", prenoms: "Jean" },
      { id: 2, nom: "Adjovi", prenoms: "Marie" },
    ],
    matieres: [
      { id: 10, nom: "Français", code: "FR" },
      { id: 20, nom: "Mathematiques", code: "MATHS" },
      { id: 30, nom: "Allemand", code: "ALL" },
    ],
    coefficients: [
      { matiere_id: 10, coefficient: 2 },
      { matiere_id: 20, coefficient: 4 },
    ],
    notes: [
      { eleve_id: 1, matiere_id: 20, type_note: "D1", valeur: 14 },
      { eleve_id: 2, matiere_id: 10, type_note: "I1", valeur: 9.5 },
    ],
  };
}

describe("GET /api/notes/export-pdf", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    appels.length = 0;
    donneesClasse();
  });

  it("401 sans session valide (ou 2FA non validée)", async () => {
    vi.mocked(getUserScope).mockRejectedValueOnce(new Error("Double authentification requise"));
    expect((await appeler("site=2&classe=15&semestre=1")).status).toBe(401);
  });

  it.each(["chef_site", "secretaire"])("403 pour le rôle %s, sans aucune lecture de données", async (role) => {
    vi.mocked(getUserScope).mockResolvedValueOnce(scope(role, { siteId: 2 }) as never);
    const res = await appeler("site=2&classe=15&semestre=1");
    expect(res.status).toBe(403);
    expect(appels).toHaveLength(0);
  });

  it.each(["site=2&classe=15", "classe=15&semestre=1", "site=2&semestre=1", "site=2&classe=15&semestre=3"])(
    "400 si un filtre obligatoire manque ou est invalide (%s)",
    async (qs) => {
      vi.mocked(getUserScope).mockResolvedValueOnce(scope("coordonnateur") as never);
      const res = await appeler(qs);
      expect(res.status).toBe(400);
      expect(await res.text()).toMatch(/site, une classe et un semestre/);
      expect(appels).toHaveLength(0);
    }
  );

  it("403 pour un superviseur sur un site hors de son périmètre", async () => {
    vi.mocked(getUserScope).mockResolvedValueOnce(scope("superviseur", { siteIds: [5] }) as never);
    const res = await appeler("site=2&classe=15&semestre=1");
    expect(res.status).toBe(403);
    expect(appels).toHaveLength(0);
  });

  it("400 si la classe n'appartient pas au site demandé", async () => {
    donnees.classes = { id: 15, nom_classe: "Terminale D", site_id: 3 };
    vi.mocked(getUserScope).mockResolvedValueOnce(scope("coordonnateur") as never);
    const res = await appeler("site=2&classe=15&semestre=1");
    expect(res.status).toBe(400);
    expect(await res.text()).toMatch(/n'appartient pas à ce site/);
  });

  it("400 si aucune matière n'a de coefficient pour la classe", async () => {
    donnees.coefficients = [];
    vi.mocked(getUserScope).mockResolvedValueOnce(scope("comptable") as never);
    const res = await appeler("site=2&classe=15&semestre=1");
    expect(res.status).toBe(400);
    expect(await res.text()).toMatch(/Coefficients/);
  });

  it("400 s'il n'y a aucun élève (option filtrée)", async () => {
    donnees.eleves = [];
    vi.mocked(getUserScope).mockResolvedValueOnce(scope("coordonnateur") as never);
    const res = await appeler("site=2&classe=15&semestre=1&option=M1");
    expect(res.status).toBe(400);
    expect(await res.text()).toMatch(/option/);
    const reqEleves = appels.find((a) => a.table === "eleves")!;
    expect(reqEleves.ops).toContainEqual(["eq", ["option_m", "M1"]]);
  });

  it("200 : PDF du superviseur sur son site, notes du semestre et des seules matières enseignées", async () => {
    vi.mocked(getUserScope).mockResolvedValueOnce(scope("superviseur", { siteIds: [2, 5] }) as never);
    const res = await appeler("site=2&classe=15&semestre=2");

    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("application/pdf");
    expect(res.headers.get("Content-Disposition")).toBe('attachment; filename="Notes_Jericho_Terminale-D_S2_2026-2027.pdf"');

    const pdf = Buffer.from(await res.arrayBuffer());
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    // 2 matières enseignées (1 page chacune) + 1 page récapitulative
    expect(pdf.toString("latin1").match(/\/Type \/Page\b/g)?.length).toBe(3);

    const reqNotes = appels.find((a) => a.table === "notes")!;
    expect(reqNotes.ops).toContainEqual(["eq", ["annee_scolaire_id", 7]]);
    expect(reqNotes.ops).toContainEqual(["eq", ["semestre", 2]]);
    expect(reqNotes.ops).toContainEqual(["in", ["matiere_id", [10, 20]]]);
    expect(reqNotes.ops.some(([op]) => op === "range")).toBe(true);
  }, 30000);
});
