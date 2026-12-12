import React from "react";
import { Document, Page, Text, View, StyleSheet, Image } from "@react-pdf/renderer";
import fs from "fs";
import path from "path";
import { TYPES_NOTE } from "@/lib/constants";
import {
  formaterMoyenne,
  formaterNote,
  type DonneesExportNotes,
  type LigneMatiereExport,
  type LigneRecapExport,
  type SectionMatiereExport,
} from "@/lib/export-notes";

/**
 * Relevé des notes d'une classe pour un semestre (A4 paysage), généré
 * exclusivement côté serveur (`/api/notes/export-pdf`, renderToStream) —
 * jamais importé dans un composant client (règle du projet, React 19).
 *
 * Une section par matière enseignée (coefficient configuré), découpée en
 * pages de LIGNES_PAR_PAGE élèves avec l'en-tête du tableau répété, puis un
 * récapitulatif : moyenne de chaque matière + moyenne générale.
 */

export interface EnteteExportNotes {
  nomSite: string;
  nomClasse: string;
  semestre: 1 | 2;
  libelleAnnee: string;
  option: string | null;
  nombreEleves: number;
  dateGeneration: string;
}

const LIGNES_PAR_PAGE = 24;

const LOGO_PATH = path.join(process.cwd(), "public/logo.png");
const HAS_LOGO = typeof window === "undefined" ? fs.existsSync(LOGO_PATH) : false;

const VERT = "#12AA00";
const VERT_FONCE = "#05330f";

const styles = StyleSheet.create({
  page: {
    paddingTop: 22,
    paddingBottom: 38,
    paddingHorizontal: 30,
    fontSize: 8.5,
    fontFamily: "Helvetica",
    color: "#1f2937",
    backgroundColor: "#ffffff",
  },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 5 },
  headerLeft: { flexDirection: "row", alignItems: "center", gap: 9 },
  logo: { width: 32, height: 32, objectFit: "contain" },
  logoFallback: { width: 32, height: 32, borderRadius: 6, backgroundColor: VERT, alignItems: "center", justifyContent: "center" },
  logoFallbackText: { color: "#ffffff", fontFamily: "Helvetica-Bold", fontSize: 10 },
  headerBrand: { fontSize: 14, fontFamily: "Helvetica-Bold", color: VERT, letterSpacing: 0.4 },
  headerDevise: { fontSize: 7.5, fontFamily: "Helvetica-Oblique", color: "#4b5563", marginTop: 1 },
  headerRight: { alignItems: "flex-end" },
  headerContacts: { fontSize: 7, color: "#6b7280" },
  headerDate: { fontSize: 7, color: "#374151", fontFamily: "Helvetica-Bold", marginTop: 2 },
  divider: { borderBottomWidth: 1.5, borderBottomColor: VERT, marginBottom: 7 },
  titleBlock: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#f4fbf4",
    borderWidth: 1,
    borderColor: "#d1fad7",
    borderRadius: 5,
    paddingVertical: 5,
    paddingHorizontal: 9,
    marginBottom: 8,
  },
  docTitle: { fontSize: 10.5, fontFamily: "Helvetica-Bold", color: VERT_FONCE, textTransform: "uppercase", letterSpacing: 0.4 },
  metaBadges: { flexDirection: "row", gap: 7 },
  badge: { fontSize: 8, fontFamily: "Helvetica-Bold", color: "#0a5c10" },
  sectionBar: {
    backgroundColor: VERT_FONCE,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  sectionTitle: { fontSize: 9.5, fontFamily: "Helvetica-Bold", color: "#ffffff", textTransform: "uppercase", letterSpacing: 0.4 },
  sectionMeta: { fontSize: 8, color: "#d1fad7" },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: VERT,
    paddingVertical: 3.5,
    paddingHorizontal: 5,
    fontSize: 7.5,
    fontFamily: "Helvetica-Bold",
    color: "#ffffff",
  },
  row: {
    flexDirection: "row",
    borderBottomWidth: 0.5,
    borderBottomColor: "#e5e7eb",
    paddingVertical: 3.4,
    paddingHorizontal: 5,
    alignItems: "center",
  },
  rowEven: { backgroundColor: "#f9fcf9" },
  cellNum: { width: "5%", color: "#6b7280" },
  cellNom: { width: "39%", fontFamily: "Helvetica-Bold", color: "#111827" },
  cellNote: { width: "8%", textAlign: "center" },
  cellCtrl: { width: "8%", textAlign: "center", color: "#6b7280" },
  cellMoy: { width: "8%", textAlign: "center", fontFamily: "Helvetica-Bold", color: VERT_FONCE },
  recapNum: { width: "4%", color: "#6b7280" },
  recapNom: { width: "27%", fontFamily: "Helvetica-Bold", color: "#111827" },
  recapMg: { width: "9%", textAlign: "center", fontFamily: "Helvetica-Bold", color: VERT_FONCE },
  recapHeaderCoef: { fontSize: 6.5, fontFamily: "Helvetica", color: "#e6f6e3" },
  /** Dans l'en-tête vert, toutes les colonnes en blanc (les couleurs de cellule grises y sont illisibles). */
  enteteBlanc: { color: "#ffffff" },
  legende: { marginTop: 6, fontSize: 7, color: "#6b7280", fontFamily: "Helvetica-Oblique" },
  footer: {
    position: "absolute",
    bottom: 14,
    left: 30,
    right: 30,
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: 0.8,
    borderTopColor: "#e5e7eb",
    paddingTop: 5,
    fontSize: 7,
    color: "#9ca3af",
  },
});

const LEGENDE =
  "I1, I2, I3 : interrogations · D1, D2 : devoirs · Ctrl : contrôle (affiché, non compté dans la moyenne). " +
  "Moyenne de la matière = moyenne de (moyenne des interrogations, D1, D2), sur les notes saisies. " +
  "Moyenne générale = somme des (moyenne × coefficient) / somme des coefficients, sur les matières notées.";

function decouper<T>(liste: T[], taille: number): T[][] {
  if (liste.length === 0) return [[]];
  const morceaux: T[][] = [];
  for (let i = 0; i < liste.length; i += taille) morceaux.push(liste.slice(i, i + taille));
  return morceaux;
}

function EnTete({ e }: { e: EnteteExportNotes }) {
  return (
    <>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          {HAS_LOGO ? (
            /* eslint-disable-next-line jsx-a11y/alt-text */
            <Image src={LOGO_PATH} style={styles.logo} />
          ) : (
            <View style={styles.logoFallback}>
              <Text style={styles.logoFallbackText}>GSR</Text>
            </View>
          )}
          <View>
            <Text style={styles.headerBrand}>GROUPE SECRET DE LA RÉUSSITE (GSR)</Text>
            <Text style={styles.headerDevise}>Méthode — Rigueur — Discipline</Text>
          </View>
        </View>
        <View style={styles.headerRight}>
          <Text style={styles.headerContacts}>Tel : +229 01 96 08 40 67 / 01 49 76 16 35</Text>
          <Text style={styles.headerContacts}>Cotonou, République du Bénin</Text>
          <Text style={styles.headerDate}>Édité le {e.dateGeneration}</Text>
        </View>
      </View>
      <View style={styles.divider} />
      <View style={styles.titleBlock}>
        <Text style={styles.docTitle}>Relevé des notes — Semestre {e.semestre}</Text>
        <View style={styles.metaBadges}>
          <Text style={styles.badge}>Année {e.libelleAnnee}</Text>
          <Text style={styles.badge}>·</Text>
          <Text style={styles.badge}>{e.nomSite}</Text>
          <Text style={styles.badge}>·</Text>
          <Text style={styles.badge}>{e.nomClasse}</Text>
          {e.option ? (
            <>
              <Text style={styles.badge}>·</Text>
              <Text style={styles.badge}>Option {e.option}</Text>
            </>
          ) : null}
          <Text style={styles.badge}>·</Text>
          <Text style={styles.badge}>
            {e.nombreEleves} élève{e.nombreEleves > 1 ? "s" : ""}
          </Text>
        </View>
      </View>
    </>
  );
}

function PiedDePage({ e }: { e: EnteteExportNotes }) {
  return (
    <View style={styles.footer} fixed>
      <Text>
        Document interne GSR — {e.nomClasse} ({e.nomSite}) — Semestre {e.semestre}, {e.libelleAnnee}
      </Text>
      <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} / ${totalPages}`} />
    </View>
  );
}

function PageMatiere({
  e,
  section,
  lignes,
  indexDepart,
  partie,
  totalParties,
}: {
  e: EnteteExportNotes;
  section: SectionMatiereExport;
  lignes: LigneMatiereExport[];
  indexDepart: number;
  partie: number;
  totalParties: number;
}) {
  return (
    <Page size="A4" orientation="landscape" style={styles.page}>
      <EnTete e={e} />
      <View style={styles.sectionBar}>
        <Text style={styles.sectionTitle}>
          {section.nom}
          {partie > 1 ? " (suite)" : ""}
        </Text>
        <Text style={styles.sectionMeta}>
          Coefficient {formaterNote(section.coefficient)}
          {totalParties > 1 ? `  ·  ${partie} / ${totalParties}` : ""}
        </Text>
      </View>
      <View style={styles.tableHeader}>
        <Text style={[styles.cellNum, styles.enteteBlanc]}>N°</Text>
        <Text style={[styles.cellNom, styles.enteteBlanc]}>NOM ET PRÉNOMS</Text>
        {TYPES_NOTE.map((t) => (
          <Text key={t} style={[t === "Ctrl" ? styles.cellCtrl : styles.cellNote, styles.enteteBlanc]}>
            {t === "Ctrl" ? "CTRL" : t}
          </Text>
        ))}
        <Text style={[styles.cellMoy, styles.enteteBlanc]}>MOYENNE</Text>
      </View>
      {lignes.map((l, i) => (
        <View key={l.eleveId} style={[styles.row, i % 2 === 1 ? styles.rowEven : {}]} wrap={false}>
          <Text style={styles.cellNum}>{indexDepart + i + 1}</Text>
          <Text style={styles.cellNom}>{l.nomComplet}</Text>
          {TYPES_NOTE.map((t) => (
            <Text key={t} style={t === "Ctrl" ? styles.cellCtrl : styles.cellNote}>
              {formaterNote(l.notes[t])}
            </Text>
          ))}
          <Text style={styles.cellMoy}>{formaterMoyenne(l.moyenne)}</Text>
        </View>
      ))}
      {partie === totalParties ? <Text style={styles.legende}>{LEGENDE}</Text> : null}
      <PiedDePage e={e} />
    </Page>
  );
}

function PageRecap({
  e,
  sections,
  lignes,
  indexDepart,
  partie,
  totalParties,
}: {
  e: EnteteExportNotes;
  sections: SectionMatiereExport[];
  lignes: LigneRecapExport[];
  indexDepart: number;
  partie: number;
  totalParties: number;
}) {
  const largeurMatiere = `${(60 / Math.max(sections.length, 1)).toFixed(2)}%`;
  const cellMatiere = { width: largeurMatiere, textAlign: "center" as const };
  return (
    <Page size="A4" orientation="landscape" style={styles.page}>
      <EnTete e={e} />
      <View style={styles.sectionBar}>
        <Text style={styles.sectionTitle}>
          Récapitulatif des moyennes{partie > 1 ? " (suite)" : ""}
        </Text>
        <Text style={styles.sectionMeta}>{totalParties > 1 ? `${partie} / ${totalParties}` : ""}</Text>
      </View>
      <View style={styles.tableHeader}>
        <Text style={[styles.recapNum, styles.enteteBlanc]}>N°</Text>
        <Text style={[styles.recapNom, styles.enteteBlanc]}>NOM ET PRÉNOMS</Text>
        {sections.map((s) => (
          <View key={s.matiereId} style={cellMatiere}>
            <Text>{s.code}</Text>
            <Text style={styles.recapHeaderCoef}>coef {formaterNote(s.coefficient)}</Text>
          </View>
        ))}
        <Text style={[styles.recapMg, styles.enteteBlanc]}>MOY. GÉN.</Text>
      </View>
      {lignes.map((l, i) => (
        <View key={l.eleveId} style={[styles.row, i % 2 === 1 ? styles.rowEven : {}]} wrap={false}>
          <Text style={styles.recapNum}>{indexDepart + i + 1}</Text>
          <Text style={styles.recapNom}>{l.nomComplet}</Text>
          {l.moyennes.map((m, j) => (
            <Text key={sections[j].matiereId} style={cellMatiere}>
              {formaterMoyenne(m)}
            </Text>
          ))}
          <Text style={styles.recapMg}>{formaterMoyenne(l.moyenneGenerale)}</Text>
        </View>
      ))}
      {partie === totalParties ? (
        <Text style={styles.legende}>
          {sections.map((s) => `${s.code} : ${s.nom}`).join(" · ")}. {LEGENDE}
        </Text>
      ) : null}
      <PiedDePage e={e} />
    </Page>
  );
}

export function NotesClassePDF({ entete, donnees }: { entete: EnteteExportNotes; donnees: DonneesExportNotes }) {
  const recapParties = decouper(donnees.recap, LIGNES_PAR_PAGE);
  return (
    <Document title={`Relevé des notes — ${entete.nomClasse} — S${entete.semestre}`} author="GSR">
      {donnees.sections.flatMap((section) => {
        const parties = decouper(section.lignes, LIGNES_PAR_PAGE);
        return parties.map((lignes, i) => (
          <PageMatiere
            key={`${section.matiereId}-${i}`}
            e={entete}
            section={section}
            lignes={lignes}
            indexDepart={i * LIGNES_PAR_PAGE}
            partie={i + 1}
            totalParties={parties.length}
          />
        ));
      })}
      {recapParties.map((lignes, i) => (
        <PageRecap
          key={`recap-${i}`}
          e={entete}
          sections={donnees.sections}
          lignes={lignes}
          indexDepart={i * LIGNES_PAR_PAGE}
          partie={i + 1}
          totalParties={recapParties.length}
        />
      ))}
    </Document>
  );
}
