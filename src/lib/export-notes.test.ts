import { describe, it, expect } from "vitest";
import {
  construireExportNotes,
  formaterMoyenne,
  formaterNote,
  lireFiltresExportNotes,
  nomFichierExportNotes,
  peutExporterNotes,
  type NoteExport,
} from "./export-notes";

const p = (o: Record<string, string>) => new URLSearchParams(o);

describe("peutExporterNotes (décision client 2026-12-12)", () => {
  it.each(["coordonnateur", "comptable", "superviseur"])("autorise %s", (r) => expect(peutExporterNotes(r)).toBe(true));
  it.each(["chef_site", "secretaire", "", "admin"])("refuse « %s »", (r) => expect(peutExporterNotes(r)).toBe(false));
});

describe("lireFiltresExportNotes : site, classe et semestre obligatoires", () => {
  it("accepte les trois filtres, option facultative", () => {
    expect(lireFiltresExportNotes(p({ site: "2", classe: "15", semestre: "2" }))).toEqual({
      filtres: { siteId: 2, classeId: 15, semestre: 2, option: null },
    });
    expect(lireFiltresExportNotes(p({ site: "2", classe: "15", semestre: "1", option: "M3" })).filtres?.option).toBe("M3");
  });

  it.each([
    [{ classe: "15", semestre: "1" }],
    [{ site: "2", semestre: "1" }],
    [{ site: "2", classe: "15" }],
    [{ site: "2", classe: "15", semestre: "3" }],
    [{ site: "0", classe: "15", semestre: "1" }],
    [{ site: "2", classe: "abc", semestre: "1" }],
    [{ site: "-1", classe: "15", semestre: "1" }],
    [{ site: "2.5", classe: "15", semestre: "1" }],
  ])("refuse %j", (params) => {
    expect(lireFiltresExportNotes(p(params)).erreur).toMatch(/site, une classe et un semestre/);
  });

  it("refuse une option inconnue", () => {
    expect(lireFiltresExportNotes(p({ site: "2", classe: "15", semestre: "1", option: "Z9" })).erreur).toBe("Option inconnue.");
  });
});

describe("construireExportNotes", () => {
  const eleves = [
    { id: 1, nom: "Kouassi", prenoms: "Jean" },
    { id: 2, nom: "Adjovi", prenoms: "Marie" },
  ];
  const matieres = [
    { id: 10, nom: "Français", code: "FR" },
    { id: 20, nom: "Mathematiques", code: "MATHS" },
    { id: 30, nom: "Allemand", code: "ALL" },
  ];
  // Allemand (30) : pas de coefficient → matière non enseignée dans la classe.
  const coefficients = [
    { matiere_id: 20, coefficient: "4.00" },
    { matiere_id: 10, coefficient: 2 },
  ];
  const notes: NoteExport[] = [
    // Jean, maths : MI = (10+14)/2 = 12 ; MM = (12 + 16 + 8) / 3 = 12 ; Ctrl ignoré
    { eleve_id: 1, matiere_id: 20, type_note: "I1", valeur: "10.00" },
    { eleve_id: 1, matiere_id: 20, type_note: "I2", valeur: 14 },
    { eleve_id: 1, matiere_id: 20, type_note: "D1", valeur: 16 },
    { eleve_id: 1, matiere_id: 20, type_note: "D2", valeur: 8 },
    { eleve_id: 1, matiere_id: 20, type_note: "Ctrl", valeur: 2 },
    // Jean, français : MM = 15
    { eleve_id: 1, matiere_id: 10, type_note: "D1", valeur: 15 },
    // Jean, allemand : note présente mais matière sans coefficient → écartée
    { eleve_id: 1, matiere_id: 30, type_note: "D1", valeur: 20 },
    // Marie : seulement un Ctrl en maths → pas de moyenne
    { eleve_id: 2, matiere_id: 20, type_note: "Ctrl", valeur: 18 },
  ];

  const d = construireExportNotes(eleves, matieres, coefficients, notes);

  it("exclut les matières sans coefficient pour la classe, garde l'ordre des matières", () => {
    expect(d.sections.map((s) => s.code)).toEqual(["FR", "MATHS"]);
    expect(d.sections.map((s) => s.coefficient)).toEqual([2, 4]);
  });

  it("garde l'ordre des élèves fourni et met le nom en majuscules", () => {
    expect(d.sections[1].lignes.map((l) => l.nomComplet)).toEqual(["KOUASSI Jean", "ADJOVI Marie"]);
  });

  it("place chaque note dans sa colonne (case vide si non saisie) et affiche le Ctrl sans le compter", () => {
    const jeanMaths = d.sections[1].lignes[0];
    expect(jeanMaths.notes).toEqual({ I1: 10, I2: 14, I3: null, D1: 16, D2: 8, Ctrl: 2 });
    expect(jeanMaths.moyenne).toBeCloseTo(12, 10);
    const marieMaths = d.sections[1].lignes[1];
    expect(marieMaths.notes.Ctrl).toBe(18);
    expect(marieMaths.moyenne).toBeNull();
  });

  it("récapitulatif : moyennes par matière et moyenne générale pondérée (même calcul que la page Moyennes)", () => {
    const [jean, marie] = d.recap;
    expect(jean.moyennes[0]).toBeCloseTo(15, 10);
    expect(jean.moyennes[1]).toBeCloseTo(12, 10);
    // (15×2 + 12×4) / (2+4) = 13 — l'allemand (20/20, sans coefficient) n'entre pas
    expect(jean.moyenneGenerale).toBeCloseTo(13, 10);
    expect(marie.moyennes).toEqual([null, null]);
    expect(marie.moyenneGenerale).toBeNull();
  });

  it("aucun coefficient → aucune section", () => {
    expect(construireExportNotes(eleves, matieres, [], notes).sections).toEqual([]);
  });
});

describe("mise en forme", () => {
  it("notes : vide si absente, décimales à la française", () => {
    expect(formaterNote(null)).toBe("");
    expect(formaterNote(15)).toBe("15");
    expect(formaterNote(12.5)).toBe("12,5");
    expect(formaterNote(12.25)).toBe("12,25");
  });
  it("moyennes : tiret si absente, toujours 2 décimales", () => {
    expect(formaterMoyenne(null)).toBe("—");
    expect(formaterMoyenne(12)).toBe("12,00");
    expect(formaterMoyenne(13.456)).toBe("13,46");
  });
  it("nom de fichier ASCII", () => {
    expect(
      nomFichierExportNotes({ nomSite: "Jéricho", nomClasse: "Terminale D", semestre: 1, libelleAnnee: "2026-2027", option: null })
    ).toBe("Notes_Jericho_Terminale-D_S1_2026-2027.pdf");
    expect(
      nomFichierExportNotes({ nomSite: "Akpakpa", nomClasse: "3ème M1", semestre: 2, libelleAnnee: "2026-2027", option: "M1" })
    ).toBe("Notes_Akpakpa_3eme-M1_M1_S2_2026-2027.pdf");
  });
});
