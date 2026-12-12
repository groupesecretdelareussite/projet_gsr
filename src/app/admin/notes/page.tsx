import Link from "next/link";
import { NotebookText, Calculator, ClipboardList } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getUserScope } from "@/lib/auth-scope";
import { PageHeader } from "@/components/admin/PageHeader";
import { EmptyState } from "@/components/admin/EmptyState";
import { Button } from "@/components/ui/button";
import { NotesGrid, type EleveOption, type MatiereOption, type NoteExistante } from "@/components/admin/notes/NotesGrid";
import { AutoSubmitOnChange } from "@/components/admin/AutoSubmitOnChange";
import { lireFiltreSiteSuperviseur } from "@/lib/site-filter-cookie";
import { SEMESTRES, OPTIONS_M, type Semestre } from "@/lib/constants";
import { ExporterNotesPdfButton } from "@/components/admin/notes/ExporterNotesPdfButton";
import { peutExporterNotes } from "@/lib/export-notes";

export default async function NotesPage(
  props: {
    searchParams: Promise<{ site_id?: string; classe_id?: string; semestre?: string; option?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  const supabase = await createClient();
  const scope = await getUserScope(supabase);
  const semestre: Semestre = searchParams.semestre === "2" ? 2 : 1;
  const estChefSiteOuSecretaire = scope.role === "chef_site" || scope.role === "secretaire";

  if (!["coordonnateur", "comptable", "superviseur", "chef_site", "secretaire"].includes(scope.role)) {
    return (
      <div>
        <PageHeader title="Notes" />
        <EmptyState icon={NotebookText} title="Non autorisé" description="Cette page ne vous est pas accessible." />
      </div>
    );
  }

  const [{ data: sites }, { data: classes }, { data: matieres }, { data: anneeEnCours }] = await Promise.all([
    supabase.from("sites").select("id, nom_site").order("nom_site"),
    supabase.from("classes").select("id, nom_classe, site_id").order("ordre"),
    supabase.from("matieres").select("id, nom, code").eq("actif", true).order("ordre"),
    supabase.from("annees_scolaires").select("id").eq("statut", "en_cours").maybeSingle(),
  ]);

  const siteIdEffectif = estChefSiteOuSecretaire
    ? scope.siteId?.toString()
    : searchParams.site_id ?? (scope.role === "superviseur" ? (await lireFiltreSiteSuperviseur())?.toString() : undefined);

  const nomSiteParId = new Map((sites ?? []).map((s) => [s.id, s.nom_site]));
  const classesFiltrees = siteIdEffectif
    ? (classes ?? []).filter((c) => String(c.site_id) === siteIdEffectif)
    : classes ?? [];

  const classeId =
    searchParams.classe_id && classesFiltrees.some((c) => String(c.id) === searchParams.classe_id)
      ? Number(searchParams.classe_id)
      : undefined;

  let eleves: EleveOption[] = [];
  let notesExistantes: NoteExistante[] = [];

  if (classeId && anneeEnCours) {
    let query = supabase
      .from("eleves")
      .select("id, nom, prenoms")
      .eq("classe_id", classeId);

    if (searchParams.option) {
      query = query.eq("option_m", searchParams.option);
    }

    const { data: elevesData } = await query.order("nom");
    eleves = elevesData ?? [];

    if (eleves.length > 0) {
      const { data: notesData } = await supabase
        .from("notes")
        .select("eleve_id, matiere_id, type_note, valeur")
        .eq("annee_scolaire_id", anneeEnCours.id)
        .eq("semestre", semestre)
        .in(
          "eleve_id",
          eleves.map((e) => e.id)
        );
      notesExistantes = notesData ?? [];
    }
  }

  return (
    <div>
      <PageHeader
        title="Notes"
        subtitle="Saisie par matière, sauvegarde automatique"
        actions={
          <>
            <Link href="/admin/notes/moyennes">
              <Button variant="outline" size="sm">
                <Calculator className="w-3.5 h-3.5" />
                Moyennes
              </Button>
            </Link>
            {peutExporterNotes(scope.role) && (
              <ExporterNotesPdfButton
                siteId={siteIdEffectif ? Number(siteIdEffectif) : null}
                classeId={classeId ?? null}
                semestre={semestre}
                option={searchParams.option && (OPTIONS_M as readonly string[]).includes(searchParams.option) ? searchParams.option : null}
              />
            )}
            {scope.role === "coordonnateur" && (
              <Link href="/admin/notes/suivi-moyennes">
                <Button variant="outline" size="sm">
                  <ClipboardList className="w-3.5 h-3.5" />
                  Suivi Moyennes
                </Button>
              </Link>
            )}
          </>
        }
      />

      <form method="get" className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3 max-w-3xl">
        {!estChefSiteOuSecretaire && (
          <select
            name="site_id"
            defaultValue={siteIdEffectif ?? ""}
            className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs sm:text-sm bg-white focus:outline-none focus:ring-1 focus:ring-primary truncate"
          >
            <option value="">Tous les sites</option>
            {sites?.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nom_site}
              </option>
            ))}
          </select>
        )}
        <select
          name="classe_id"
          defaultValue={classeId ? String(classeId) : ""}
          className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs sm:text-sm bg-white focus:outline-none focus:ring-1 focus:ring-primary truncate"
        >
          <option value="">Choisir une classe</option>
          {classesFiltrees.map((c) => (
            <option key={c.id} value={c.id}>
              {siteIdEffectif ? c.nom_classe : `${c.nom_classe} — ${nomSiteParId.get(c.site_id) ?? "?"}`}
            </option>
          ))}
        </select>
        <select
          name="semestre"
          defaultValue={String(semestre)}
          className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs sm:text-sm bg-white focus:outline-none focus:ring-1 focus:ring-primary truncate"
        >
          {SEMESTRES.map((s) => (
            <option key={s} value={s}>
              Semestre {s}
            </option>
          ))}
        </select>
        <select
          name="option"
          defaultValue={searchParams.option ?? ""}
          className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs sm:text-sm bg-white focus:outline-none focus:ring-1 focus:ring-primary truncate"
        >
          <option value="">Toutes les options</option>
          {OPTIONS_M.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
        <AutoSubmitOnChange />
      </form>

      {!classeId ? (
        <EmptyState icon={NotebookText} title="Choisissez une classe" description="Sélectionnez une classe ci-dessus pour saisir ses notes." />
      ) : !anneeEnCours ? (
        <EmptyState icon={NotebookText} title="Aucune année scolaire en cours" description="Configurez une année scolaire en_cours avant de saisir des notes." />
      ) : eleves.length === 0 ? (
        <EmptyState icon={NotebookText} title="Aucun élève" description="Cette classe n'a aucun élève pour ce filtre." />
      ) : (matieres ?? []).length === 0 ? (
        <EmptyState icon={NotebookText} title="Aucune matière active" description="Activez au moins une matière dans les données de référence." />
      ) : (
        <NotesGrid
          key={`${classeId}-${semestre}-${searchParams.option ?? "all"}`}
          eleves={eleves}
          matieres={(matieres ?? []) as MatiereOption[]}
          notesExistantes={notesExistantes}
          anneeScolaireId={anneeEnCours.id}
          semestre={semestre}
        />
      )}
    </div>
  );
}
