import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

/**
 * Audit sécurité 2026-11-30 (M2) — `sql/036` ne laisse lire, avec la session
 * d'un utilisateur, que ces colonnes de public.users. Tout code qui lit
 * public.users SANS le client service-role (variable `supabaseAdmin` /
 * `admin`) doit s'y limiter, sinon la requête échoue en production
 * (« permission denied for column »). L'e-mail ne se lit que côté serveur,
 * avec le client service-role.
 */
const COLONNES_LISIBLES = new Set(["id", "username", "role", "site_id", "actif"]);

function fichiersSource(dir: string): string[] {
  return readdirSync(dir).flatMap((nom) => {
    const chemin = join(dir, nom);
    if (statSync(chemin).isDirectory()) return fichiersSource(chemin);
    return /\.tsx?$/.test(nom) && !/\.test\.tsx?$/.test(nom) ? [chemin] : [];
  });
}

const colonnes = (liste: string) =>
  liste
    .split(",")
    .map((c) => c.trim().split(":").pop()!.trim())
    .filter(Boolean);

const lectures: { lieu: string; colonnes: string[] }[] = [];
for (const fichier of fichiersSource(join(process.cwd(), "src"))) {
  const source = readFileSync(fichier, "utf8");
  const lieu = relative(process.cwd(), fichier);

  // 1. Lectures directes : <client>.from("users").select("...")
  for (const m of source.matchAll(/(\w+)\s*\n?\s*\.from\("users"\)\s*\n?\s*\.select\("([^"]*)"/g)) {
    if (/^(supabaseAdmin|admin)$/.test(m[1])) continue;
    lectures.push({ lieu: `${lieu} (${m[1]}.from("users"))`, colonnes: colonnes(m[2]) });
  }
  // 2. Jointures PostgREST : users(...) dans une chaîne de select
  for (const m of source.matchAll(/["'`][^"'`]*?\busers(?:!\w+)?\(([^)]*)\)[^"'`]*["'`]/g)) {
    lectures.push({ lieu: `${lieu} (jointure users(${m[1]}))`, colonnes: colonnes(m[1]) });
  }
}

describe("Lectures de public.users avec la session utilisateur (M2)", () => {
  it("des lectures sont bien détectées", () => {
    expect(lectures.length).toBeGreaterThan(2);
  });

  it.each(lectures.map((l) => [l.lieu, l.colonnes]))("%s", (_lieu, cols) => {
    for (const c of cols as string[]) {
      expect(COLONNES_LISIBLES.has(c), `colonne « ${c} » non lisible via l'API depuis sql/036 (lire côté serveur avec supabaseAdmin)`).toBe(true);
    }
  });
});

describe("sql/036 : contenu attendu", () => {
  const sql = readFileSync(join(process.cwd(), "sql/036_users_lecture_restreinte.sql"), "utf8");

  it("retire la lecture globale de public.users et n'accorde jamais email", () => {
    expect(sql).toMatch(/REVOKE SELECT ON public\.users FROM anon, authenticated;/);
    const grant = sql.match(/GRANT SELECT \(([^)]*)\) ON public\.users TO authenticated;/);
    expect(grant).not.toBeNull();
    expect(new Set(colonnes(grant![1]))).toEqual(COLONNES_LISIBLES);
  });

  it("réserve la lecture des autres fiches aux agents actifs", () => {
    expect(sql).toMatch(/CREATE POLICY "users_lecture_staff" ON public\.users\s+FOR SELECT TO authenticated\s+USING \(\(SELECT public\.est_staff_actif\(\)\)\);/);
    expect(sql).not.toMatch(/auth\.role\(\) = 'authenticated'\)/);
  });

  it("retire resolve_staff_email aux comptes connectés", () => {
    expect(sql).toMatch(/REVOKE EXECUTE ON FUNCTION public\.resolve_staff_email\(text\) FROM PUBLIC, anon, authenticated;/);
  });
});
