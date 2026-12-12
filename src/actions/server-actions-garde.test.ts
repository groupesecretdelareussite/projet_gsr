import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

/**
 * Audit sécurité 2026-11-30 (M1) — garde-fou global des Server Actions.
 *
 * Toute fonction exportée d'un fichier `"use server"` peut devenir un point
 * d'entrée appelable depuis n'importe quel navigateur. Chacune doit donc
 * contenir un contrôle d'accès (session staff, session professeur, session
 * parent, ou limitation anti-brute-force pour les écrans de connexion), OU
 * figurer dans la liste ci-dessous des actions publiques par conception.
 *
 * Une fonction utilitaire sans contrôle (calcul, lecture interne) ne doit
 * PAS vivre dans un fichier `"use server"` : la placer dans `src/lib/`
 * (ex. `src/lib/td-solde.ts`).
 */

/** Actions volontairement accessibles sans session — chacune justifiée. */
const ACTIONS_PUBLIQUES: Record<string, string> = {
  logout: "déconnexion : sans effet sans session",
  demanderReinitialisationMotDePasse: "mot de passe oublié staff : réponse générique, débit limité par Supabase Auth",
  reinitialiserMotDePasseAvecTokenProfTD: "protégée par le jeton e-mail à usage unique (256 bits, haché, 15 min)",
};

/** Contrôles d'accès reconnus dans le corps d'une action. */
const CONTROLES = [
  /getUserScope\(/,
  /getScope\w*\(/,
  /assert\w*\(/,
  /exigerCoordonnateurTD\(/,
  /getTdProfesseurSession\(/,
  /getProfesseurIdAndAssert\(/,
  /getParentSession\(/,
  /tropDeTentatives\(/,
  /auth\.getUser\(/,
];

function fichiersTs(dir: string): string[] {
  return readdirSync(dir).flatMap((nom) => {
    const chemin = join(dir, nom);
    if (statSync(chemin).isDirectory()) return nom === "node_modules" ? [] : fichiersTs(chemin);
    return /\.tsx?$/.test(nom) && !/\.test\.tsx?$/.test(nom) ? [chemin] : [];
  });
}

const racine = join(process.cwd(), "src");
const fichiersUseServer = fichiersTs(racine).filter((f) => /^\s*["']use server["']/.test(readFileSync(f, "utf8")));

const actions = fichiersUseServer.flatMap((fichier) => {
  const source = readFileSync(fichier, "utf8");
  return [...source.matchAll(/^export async function (\w+)/gm)].map((m) => {
    const finCorps = source.indexOf("\nexport ", m.index! + m[0].length);
    return {
      nom: m[1],
      fichier: relative(process.cwd(), fichier),
      corps: source.slice(m.index!, finCorps === -1 ? undefined : finCorps),
    };
  });
});

describe("Server Actions : contrôle d'accès obligatoire", () => {
  it("les fichiers « use server » sont bien trouvés", () => {
    expect(fichiersUseServer.length).toBeGreaterThan(20);
    expect(actions.length).toBeGreaterThan(100);
  });

  it("aucune autre forme d'export ne contourne ce contrôle", () => {
    for (const fichier of fichiersUseServer) {
      const source = readFileSync(fichier, "utf8");
      expect(source, `${fichier} : export non vérifiable par ce test`).not.toMatch(/^export (const|function|default|\{)/m);
    }
  });

  it.each(actions.map((a) => [`${a.fichier} › ${a.nom}`, a]))("%s", (_libelle, action) => {
    const { nom, corps } = action as (typeof actions)[number];
    if (nom in ACTIONS_PUBLIQUES) return;
    expect(
      CONTROLES.some((r) => r.test(corps)),
      `« ${nom} » n'a aucun contrôle d'accès. Ajoutez-en un, déplacez la fonction hors du fichier "use server" (src/lib/), ou justifiez-la dans ACTIONS_PUBLIQUES.`
    ).toBe(true);
  });

  it("la liste des actions publiques ne contient que des actions qui existent", () => {
    const noms = new Set(actions.map((a) => a.nom));
    for (const nom of Object.keys(ACTIONS_PUBLIQUES)) expect(noms.has(nom), nom).toBe(true);
  });

  it("le calcul du solde professeur n'est plus une Server Action (M1)", () => {
    expect(actions.some((a) => a.nom === "recupererSoldeEtGainsProfesseur")).toBe(false);
    expect(actions.some((a) => a.nom === "obtenirExonerationEleve")).toBe(false);
  });
});
