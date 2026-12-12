import { NextRequest, NextResponse } from "next/server";
import { renderToStream } from "@react-pdf/renderer";
import React from "react";
import { createClient } from "@/lib/supabase/server";
import { getUserScope, siteInScope } from "@/lib/auth-scope";
import { lireParLots } from "@/lib/lecture-par-lots";
import { messageErreurPublic } from "@/lib/erreurs";
import {
  construireExportNotes,
  lireFiltresExportNotes,
  nomFichierExportNotes,
  peutExporterNotes,
  type NoteExport,
} from "@/lib/export-notes";
import { NotesClassePDF, type EnteteExportNotes } from "@/components/admin/notes/NotesClassePDF";

export const dynamic = "force-dynamic";

const texte = (message: string, status: number) =>
  new NextResponse(message, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });

/**
 * GET /api/notes/export-pdf?site=…&classe=…&semestre=1|2[&option=…]
 *
 * Relevé PDF des notes d'une classe pour un semestre de l'année en cours
 * (décision client 2026-12-12). Réservé au coordonnateur, au comptable et au
 * superviseur (ses sites uniquement). Site, classe et semestre obligatoires ;
 * la classe doit appartenir au site. Lecture avec la session de l'agent :
 * la RLS s'applique en plus des contrôles ci-dessous.
 */
export async function GET(request: NextRequest) {
  const supabase = await createClient();

  // 1. Session et rôle
  let scope;
  try {
    scope = await getUserScope(supabase);
  } catch {
    return texte("Session expirée ou double authentification requise : reconnectez-vous.", 401);
  }
  if (!peutExporterNotes(scope.role)) {
    return texte("L'export des notes est réservé au coordonnateur, au comptable et au superviseur.", 403);
  }

  // 2. Filtres obligatoires
  const { filtres, erreur } = lireFiltresExportNotes(request.nextUrl.searchParams);
  if (!filtres) return texte(erreur, 400);
  const { siteId, classeId, semestre, option } = filtres;

  // 3. Périmètre : site autorisé, classe rattachée à ce site
  if (!siteInScope(scope, siteId)) {
    return texte("Ce site ne fait pas partie de votre périmètre.", 403);
  }

  try {
    const [{ data: site }, { data: classe }, { data: annee }] = await Promise.all([
      supabase.from("sites").select("id, nom_site").eq("id", siteId).maybeSingle(),
      supabase.from("classes").select("id, nom_classe, site_id").eq("id", classeId).maybeSingle(),
      supabase.from("annees_scolaires").select("id, libelle").eq("statut", "en_cours").maybeSingle(),
    ]);
    if (!site) return texte("Site introuvable.", 404);
    if (!classe || classe.site_id !== siteId) {
      return texte("La classe choisie n'appartient pas à ce site.", 400);
    }
    if (!annee) return texte("Aucune année scolaire en cours.", 400);

    // 4. Élèves, matières enseignées (coefficient configuré pour la classe)
    let elevesQuery = supabase.from("eleves").select("id, nom, prenoms").eq("classe_id", classeId);
    if (option) elevesQuery = elevesQuery.eq("option_m", option);

    const [elevesRes, matieresRes, coefficientsRes] = await Promise.all([
      elevesQuery.order("nom").order("prenoms").order("id"),
      supabase.from("matieres").select("id, nom, code").eq("actif", true).order("ordre"),
      supabase.from("coefficients").select("matiere_id, coefficient").eq("classe_id", classeId),
    ]);
    for (const r of [elevesRes, matieresRes, coefficientsRes]) if (r.error) throw r.error;

    const eleves = elevesRes.data ?? [];
    const matieres = matieresRes.data ?? [];
    const coefficients = coefficientsRes.data ?? [];

    if (eleves.length === 0) {
      return texte(option ? "Aucun élève de cette option dans la classe." : "Aucun élève dans cette classe.", 400);
    }
    const matiereIds = matieres.filter((m) => coefficients.some((c) => c.matiere_id === m.id)).map((m) => m.id);
    if (matiereIds.length === 0) {
      return texte(
        "Aucune matière n'a de coefficient pour cette classe : configurez-les dans Paramètres > Coefficients.",
        400
      );
    }

    // 5. Notes du semestre — lecture par lots (une classe dépasse vite le
    //    plafond de lignes PostgREST : 50 élèves × 10 matières × 6 notes).
    const notes = await lireParLots<NoteExport>((from, to) =>
      supabase
        .from("notes")
        .select("eleve_id, matiere_id, type_note, valeur")
        .eq("annee_scolaire_id", annee.id)
        .eq("semestre", semestre)
        .in("eleve_id", eleves.map((e) => e.id))
        .in("matiere_id", matiereIds)
        .order("id")
        .range(from, to)
    );

    const donnees = construireExportNotes(eleves, matieres, coefficients, notes);

    const maintenant = new Date();
    const entete: EnteteExportNotes = {
      nomSite: site.nom_site,
      nomClasse: classe.nom_classe,
      semestre,
      libelleAnnee: annee.libelle,
      option,
      nombreEleves: eleves.length,
      dateGeneration: maintenant.toLocaleString("fr-FR", {
        timeZone: "Africa/Porto-Novo",
        dateStyle: "short",
        timeStyle: "short",
      }),
    };

    const document = React.createElement(NotesClassePDF, { entete, donnees }) as unknown as Parameters<
      typeof renderToStream
    >[0];
    const flux = await renderToStream(document);

    const nomFichier = nomFichierExportNotes({
      nomSite: site.nom_site,
      nomClasse: classe.nom_classe,
      semestre,
      libelleAnnee: annee.libelle,
      option,
    });

    return new Response(flux as unknown as ReadableStream, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${nomFichier}"`,
        "Cache-Control": "private, no-cache, no-store, must-revalidate",
      },
    });
  } catch (err) {
    return texte(messageErreurPublic(err, "api.notes.export-pdf", "Impossible de générer le PDF des notes."), 500);
  }
}
