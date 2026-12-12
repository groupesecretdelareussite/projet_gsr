import { calculerMoyenneMatiere, calculerMoyenneGenerale, type NoteMatiere } from "@/lib/moyennes";
import { OPTIONS_M, TYPES_NOTE, type Semestre, type TypeNote } from "@/lib/constants";

/**
 * Export PDF des notes d'une classe (site + classe + semestre obligatoires,
 * option facultative, année scolaire en cours uniquement) — décision client
 * 2026-12-12. Partie pure : contrôle des filtres, préparation des données,
 * mise en forme. La route `src/app/api/notes/export-pdf/route.ts` lit la
 * base et le composant `NotesClassePDF` met en page.
 *
 * Règles :
 *   - seules les matières qui ont un coefficient pour la classe sont
 *     exportées (pas de coefficient = matière non enseignée dans la classe) ;
 *   - moyennes calculées par `src/lib/moyennes.ts`, exactement comme la page
 *     Moyennes (Ctrl affiché mais jamais compté).
 */

/** Rôles autorisés à exporter (décision client 2026-12-12). */
export const ROLES_EXPORT_NOTES = ["coordonnateur", "comptable", "superviseur"] as const;

export function peutExporterNotes(role: string): boolean {
  return (ROLES_EXPORT_NOTES as readonly string[]).includes(role);
}

export interface FiltresExportNotes {
  siteId: number;
  classeId: number;
  semestre: Semestre;
  option: string | null;
}

function entierPositif(valeur: string | null): number | null {
  if (!valeur || !/^\d+$/.test(valeur)) return null;
  const n = Number(valeur);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

/** Site, classe et semestre sont obligatoires ; l'option est facultative mais doit être connue. */
export function lireFiltresExportNotes(
  params: URLSearchParams
): { filtres: FiltresExportNotes; erreur?: undefined } | { filtres?: undefined; erreur: string } {
  const siteId = entierPositif(params.get("site"));
  const classeId = entierPositif(params.get("classe"));
  const semestreBrut = params.get("semestre");
  const optionBrute = params.get("option")?.trim() || null;

  if (!siteId || !classeId || (semestreBrut !== "1" && semestreBrut !== "2")) {
    return { erreur: "Choisissez un site, une classe et un semestre avant d'exporter." };
  }
  if (optionBrute && !(OPTIONS_M as readonly string[]).includes(optionBrute)) {
    return { erreur: "Option inconnue." };
  }
  return { filtres: { siteId, classeId, semestre: semestreBrut === "2" ? 2 : 1, option: optionBrute } };
}

export interface EleveExport {
  id: number;
  nom: string;
  prenoms: string;
}

export interface MatiereExport {
  id: number;
  nom: string;
  code: string;
}

export interface CoefficientExport {
  matiere_id: number;
  coefficient: number | string;
}

export interface NoteExport {
  eleve_id: number;
  matiere_id: number;
  type_note: TypeNote;
  valeur: number | string;
}

export interface LigneMatiereExport {
  eleveId: number;
  nomComplet: string;
  notes: Record<TypeNote, number | null>;
  moyenne: number | null;
}

export interface SectionMatiereExport {
  matiereId: number;
  nom: string;
  code: string;
  coefficient: number;
  lignes: LigneMatiereExport[];
}

export interface LigneRecapExport {
  eleveId: number;
  nomComplet: string;
  /** Même ordre que `sections`. */
  moyennes: (number | null)[];
  moyenneGenerale: number | null;
}

export interface DonneesExportNotes {
  sections: SectionMatiereExport[];
  recap: LigneRecapExport[];
}

const notesVides = (): Record<TypeNote, number | null> =>
  Object.fromEntries(TYPES_NOTE.map((t) => [t, null])) as Record<TypeNote, number | null>;

/**
 * Construit les sections par matière et le récapitulatif. `matieres` est
 * attendu dans l'ordre d'affichage (colonne `ordre`) ; les matières sans
 * coefficient pour la classe et leurs notes sont écartées.
 */
export function construireExportNotes(
  eleves: EleveExport[],
  matieres: MatiereExport[],
  coefficients: CoefficientExport[],
  notes: NoteExport[]
): DonneesExportNotes {
  const coefficientParMatiere = new Map<number, number>();
  for (const c of coefficients) {
    const valeur = Number(c.coefficient);
    if (Number.isFinite(valeur) && valeur > 0) coefficientParMatiere.set(c.matiere_id, valeur);
  }
  const matieresEnseignees = matieres.filter((m) => coefficientParMatiere.has(m.id));

  const notesParEleveMatiere = new Map<string, NoteMatiere[]>();
  for (const n of notes) {
    if (!coefficientParMatiere.has(n.matiere_id)) continue;
    const cle = `${n.eleve_id}-${n.matiere_id}`;
    const liste = notesParEleveMatiere.get(cle) ?? [];
    liste.push({ type_note: n.type_note, valeur: Number(n.valeur) });
    notesParEleveMatiere.set(cle, liste);
  }

  const nomComplet = (e: EleveExport) => `${e.nom.toUpperCase()} ${e.prenoms}`.trim();

  const sections: SectionMatiereExport[] = matieresEnseignees.map((m) => {
    const coefficient = coefficientParMatiere.get(m.id)!;
    return {
      matiereId: m.id,
      nom: m.nom,
      code: m.code,
      coefficient,
      lignes: eleves.map((e) => {
        const notesEleve = notesParEleveMatiere.get(`${e.id}-${m.id}`) ?? [];
        const parType = notesVides();
        for (const n of notesEleve) parType[n.type_note] = n.valeur;
        return {
          eleveId: e.id,
          nomComplet: nomComplet(e),
          notes: parType,
          moyenne: calculerMoyenneMatiere(notesEleve, coefficient).moyenneMatiere,
        };
      }),
    };
  });

  const recap: LigneRecapExport[] = eleves.map((e) => {
    const resultats = matieresEnseignees.map((m) => ({
      matiereId: m.id,
      resultat: calculerMoyenneMatiere(notesParEleveMatiere.get(`${e.id}-${m.id}`) ?? [], coefficientParMatiere.get(m.id)!),
    }));
    return {
      eleveId: e.id,
      nomComplet: nomComplet(e),
      moyennes: resultats.map((r) => r.resultat.moyenneMatiere),
      moyenneGenerale: calculerMoyenneGenerale(resultats).moyenneGenerale,
    };
  });

  return { sections, recap };
}

/** Note brute : vide si absente, sinon jusqu'à 2 décimales à la française (« 12,5 »). */
export function formaterNote(valeur: number | null): string {
  if (valeur === null) return "";
  return valeur.toLocaleString("fr-FR", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

/** Moyenne : « — » si non calculable, sinon 2 décimales (« 12,50 »). */
export function formaterMoyenne(valeur: number | null): string {
  if (valeur === null) return "—";
  return valeur.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Fragment de nom de fichier ASCII (en-tête Content-Disposition). */
function fragmentFichier(texte: string): string {
  return (
    texte
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "x"
  );
}

/** Ex. `Notes_Jericho_Terminale-D_S1_2026-2027.pdf` (option ajoutée si filtrée). */
export function nomFichierExportNotes(p: {
  nomSite: string;
  nomClasse: string;
  semestre: Semestre;
  libelleAnnee: string;
  option: string | null;
}): string {
  const morceaux = [
    "Notes",
    fragmentFichier(p.nomSite),
    fragmentFichier(p.nomClasse),
    ...(p.option ? [fragmentFichier(p.option)] : []),
    `S${p.semestre}`,
    fragmentFichier(p.libelleAnnee),
  ];
  return `${morceaux.join("_")}.pdf`;
}
