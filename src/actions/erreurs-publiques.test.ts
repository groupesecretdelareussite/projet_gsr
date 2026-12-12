import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

/**
 * Audit sécurité 2026-11-30 (F2) — garde-fou global.
 *
 * Aucune Server Action, route API ou outil de l'agent IA ne renvoie le
 * message brut d'une erreur (`xxx.message`) : il révèle les noms internes de
 * la base. Passer par `messageErreurPublic(err, "contexte")` (src/lib/erreurs.ts).
 * Seuls les journaux serveur (`console.error`…) et les tests de chaîne
 * (`xxx.message.includes(…)`) peuvent lire `.message`.
 */

function fichiersTs(dir: string): string[] {
  return readdirSync(dir).flatMap((nom) => {
    const chemin = join(dir, nom);
    if (statSync(chemin).isDirectory()) return fichiersTs(chemin);
    return /\.tsx?$/.test(nom) && !/\.test\.tsx?$/.test(nom) ? [chemin] : [];
  });
}

const racine = process.cwd();
const fichiers = [
  ...fichiersTs(join(racine, "src/actions")),
  ...fichiersTs(join(racine, "src/app/api")),
  join(racine, "src/lib/ai/tools.ts"),
];

const LECTURE_AUTORISEE = [
  /console\.(error|warn|log|info)\(/, // journal serveur
  /\.message\.includes\(/, // reconnaissance d'un message métier
  /\.message &&/, // test de présence
  /typeof .*\.message/, // test de type
];

const fuites = fichiers.flatMap((fichier) =>
  readFileSync(fichier, "utf8")
    .split("\n")
    .map((ligne, i) => ({ ligne: ligne.trim(), lieu: `${relative(racine, fichier)}:${i + 1}` }))
    .filter(({ ligne }) => /\b\w+\??\.message\b/.test(ligne))
    .filter(({ ligne }) => !ligne.startsWith("//") && !ligne.startsWith("*"))
    .filter(({ ligne }) => !LECTURE_AUTORISEE.some((r) => r.test(ligne)))
);

describe("Aucun message d'erreur brut renvoyé au navigateur (F2)", () => {
  it("les fichiers sont bien trouvés", () => {
    expect(fichiers.length).toBeGreaterThan(30);
  });

  it("aucune lecture de .message hors journaux", () => {
    expect(fuites.map((f) => `${f.lieu}  ${f.ligne}`)).toEqual([]);
  });

  it("messageErreurPublic est effectivement utilisé", () => {
    const usages = fichiers.reduce((n, f) => n + (readFileSync(f, "utf8").match(/messageErreurPublic\(/g)?.length ?? 0), 0);
    expect(usages).toBeGreaterThan(100);
  });
});
