import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn(async () => ({})) }));
vi.mock("@/lib/auth-scope", () => ({ getUserScope: vi.fn() }));

import { getUserScope } from "@/lib/auth-scope";
import { exigerCoordonnateurTD } from "./td-coord-guard";

/** Audit sécurité 2026-11-30 — faille E3 (données du Portail TD envoyées aux non-coordonnateurs). */

const scope = (role: string) => ({ userId: "u", username: "x", role, siteId: null, siteIds: [], isGlobal: false });

describe("exigerCoordonnateurTD", () => {
  beforeEach(() => vi.clearAllMocks());

  it("autorise le coordonnateur", async () => {
    vi.mocked(getUserScope).mockResolvedValueOnce(scope("coordonnateur") as never);
    expect(await exigerCoordonnateurTD()).toMatchObject({ role: "coordonnateur" });
  });

  it.each(["comptable", "superviseur", "chef_site", "secretaire"])("refuse le rôle %s", async (role) => {
    vi.mocked(getUserScope).mockResolvedValueOnce(scope(role) as never);
    expect(await exigerCoordonnateurTD()).toBeNull();
  });

  it("refuse sans session, compte désactivé ou 2FA non validée", async () => {
    vi.mocked(getUserScope).mockRejectedValueOnce(new Error("Double authentification requise"));
    expect(await exigerCoordonnateurTD()).toBeNull();
  });
});

/** Toutes les pages du Portail TD coordonnateur. */
function pagesCoordTD(dir = join(process.cwd(), "src/app/td/coord")): string[] {
  return readdirSync(dir).flatMap((nom) => {
    const chemin = join(dir, nom);
    if (statSync(chemin).isDirectory()) return pagesCoordTD(chemin);
    return nom === "page.tsx" ? [chemin] : [];
  });
}

describe("Chaque page de /td/coord appelle la garde AVANT toute lecture de données", () => {
  const pages = pagesCoordTD();

  it("les 9 pages connues sont trouvées", () => {
    expect(pages.length).toBeGreaterThanOrEqual(9);
  });

  it.each(pages.map((p) => [p.split("src/app/")[1], p]))("%s", (_nom, chemin) => {
    const source = readFileSync(chemin, "utf8");
    const debut = source.indexOf("export default async function");
    expect(debut, "page sans « export default async function »").toBeGreaterThan(-1);
    const corps = source.slice(debut);

    const garde = corps.indexOf("if (!(await exigerCoordonnateurTD())) return null;");
    expect(garde, "garde exigerCoordonnateurTD() absente").toBeGreaterThan(-1);

    // Aucune lecture de données avant la garde.
    for (const acces of ["createServiceRoleClient(", "createClient(", ".from(", ".rpc("]) {
      const i = corps.indexOf(acces);
      if (i !== -1) expect(i, `« ${acces} » avant la garde`).toBeGreaterThan(garde);
    }
  });
});
