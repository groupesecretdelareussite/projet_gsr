import { Calculator, Wallet, GraduationCap, Receipt } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { getUserScope } from "@/lib/auth-scope";
import { PageHeader } from "@/components/admin/PageHeader";
import { EmptyState } from "@/components/admin/EmptyState";
import { KpiCard } from "@/components/admin/KpiCard";
import { DataTable, type DataTableColumn, type MobileCardConfig } from "@/components/admin/DataTable";
import { AutoSubmitOnChange } from "@/components/admin/AutoSubmitOnChange";
import { NouvelleDepenseDialog } from "@/components/admin/comptabilite/NouvelleDepenseDialog";
import { ModifierDepenseDialog } from "@/components/admin/comptabilite/ModifierDepenseDialog";
import { SupprimerDepenseButton } from "@/components/admin/comptabilite/SupprimerDepenseButton";
import { ExporterExcelButton } from "@/components/admin/ExporterExcelButton";
import { EntreesSortiesChart } from "@/components/admin/comptabilite/EntreesSortiesChart";
import { ACTIONS_HOVER_REVEAL } from "@/lib/utils";
import { moisCourant } from "@/lib/paiements";
import { MOIS_SCOLAIRES, type MoisScolaire } from "@/lib/constants";
import { parseDateLocale, formaterDateCourt } from "@/lib/date-utils";
import { chargerDonneesComptables, calculerCaisses, type DepenseComptable } from "@/lib/comptabilite";

type DepenseRow = DepenseComptable;

/** §11 GSR_ARCHITECTURE.md — Comptabilité globale, accès coordonnateur + comptable uniquement. */
export default async function ComptabilitePage(
  props: {
    searchParams: Promise<{ annee_id?: string; mois?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  const scope = await getUserScope(await createClient());

  if (!["coordonnateur", "comptable"].includes(scope.role)) {
    return (
      <div>
        <PageHeader title="Comptabilité" />
        <EmptyState icon={Calculator} title="Non autorisé" description="Cette page ne vous est pas accessible." />
      </div>
    );
  }

  const supabaseAdmin = createServiceRoleClient();

  const [{ data: annees }, { data: categories }] = await Promise.all([
    supabaseAdmin.from("annees_scolaires").select("id, libelle, statut, date_debut, date_fin").order("date_debut", { ascending: false }),
    supabaseAdmin.from("categories_depenses").select("id, nom").order("nom"),
  ]);

  const anneesList = annees ?? [];
  const anneeSelectionnee =
    (searchParams.annee_id ? anneesList.find((a) => a.id === Number(searchParams.annee_id)) : undefined) ??
    anneesList.find((a) => a.statut === "en_cours") ??
    anneesList[0];

  if (!anneeSelectionnee) {
    return (
      <div>
        <PageHeader title="Comptabilité" subtitle="Vue consolidée entrées / sorties" />
        <EmptyState icon={Calculator} title="Aucune année scolaire" description="Configurez une année scolaire pour voir la comptabilité." />
      </div>
    );
  }

  // Source unique partagée avec l'agent IA (src/lib/comptabilite.ts) : lecture
  // paginée (plafond PostgREST) et règle TD unique — une séance n'est comptée
  // que si un professeur y est `Valide` ET que sa semaine est `cloturee`
  // (src/lib/td-remunerations.ts).
  // Bilan de l'année sélectionnée (Synthèse, graphique, dépenses) ET cumul
  // depuis le début pour les deux Caisses : ce sont des trésoreries, elles ne
  // repartent pas à zéro au changement d'année et ne suivent ni le sélecteur
  // d'année ni le filtre mensuel.
  const [donnees, donneesCumul] = await Promise.all([
    chargerDonneesComptables(supabaseAdmin, anneeSelectionnee),
    chargerDonneesComptables(supabaseAdmin),
  ]);
  const { paiements, penalites, recompenses, creneauxRemuneres } = donnees;
  const depensesRows = donnees.depenses;

  // --- Deux Caisses (cumul toutes années) ---
  const { caisseCourante: soldeCaisseCourante, caisseProf: soldeCaisseProf } = calculerCaisses(donneesCumul);

  const moisFiltre = (searchParams.mois as MoisScolaire | undefined) ?? undefined;

  // --- KPI / synthèse — respectent le filtre "mois" s'il est présent ---
  // Les pénalités n'ont pas de mois_souscription (forfait hors-mois, §013) —
  // filtrées comme les dépenses/rémunérations, via moisCourant(date_paiement).
  const paiementsKpi = moisFiltre ? paiements.filter((p) => p.mois_souscription === moisFiltre) : paiements;
  const penalitesKpi = moisFiltre
    ? penalites.filter((p) => moisCourant(parseDateLocale(p.date_paiement)) === moisFiltre)
    : penalites;
  const creneauxKpi = moisFiltre ? creneauxRemuneres.filter((c) => moisCourant(parseDateLocale(c.dateTd)) === moisFiltre) : creneauxRemuneres;
  const recompensesKpi = moisFiltre ? recompenses.filter((r) => r.mois === moisFiltre) : recompenses;
  const depensesKpi = moisFiltre ? depensesRows.filter((d) => moisCourant(parseDateLocale(d.date_depense)) === moisFiltre) : depensesRows;

  const totalPaiementsTd = paiementsKpi.reduce((s, p) => s + p.montant_paye, 0);
  const totalPenalites = penalitesKpi.reduce((s, p) => s + Number(p.montant), 0);
  const totalEntrees = totalPaiementsTd + totalPenalites;
  const totalRemunerations = creneauxKpi.reduce((s, c) => s + c.montant, 0);
  const totalRecompensesEleves = recompensesKpi.reduce((s, r) => s + Number(r.montant), 0);
  const totalDepensesAnnexes = depensesKpi.reduce((s, d) => s + Number(d.montant), 0);
  const totalSorties = totalRemunerations + totalRecompensesEleves + totalDepensesAnnexes;
  const resultatNet = totalEntrees - totalSorties;

  // --- Graphique mensuel — toujours les 8 mois, indépendant du filtre "mois" ---
  const entreesParMois = new Map<MoisScolaire, number>();
  for (const p of paiements) {
    entreesParMois.set(p.mois_souscription, (entreesParMois.get(p.mois_souscription) ?? 0) + p.montant_paye);
  }
  for (const p of penalites) {
    const m = moisCourant(parseDateLocale(p.date_paiement));
    if (m) entreesParMois.set(m, (entreesParMois.get(m) ?? 0) + Number(p.montant));
  }
  const sortiesParMois = new Map<MoisScolaire, number>();
  for (const c of creneauxRemuneres) {
    const m = moisCourant(parseDateLocale(c.dateTd));
    if (m) sortiesParMois.set(m, (sortiesParMois.get(m) ?? 0) + c.montant);
  }
  for (const r of recompenses) {
    const m = r.mois as MoisScolaire;
    if (m) sortiesParMois.set(m, (sortiesParMois.get(m) ?? 0) + Number(r.montant));
  }
  for (const d of depensesRows) {
    const m = moisCourant(parseDateLocale(d.date_depense));
    if (m) sortiesParMois.set(m, (sortiesParMois.get(m) ?? 0) + Number(d.montant));
  }
  const donneesMensuelles = MOIS_SCOLAIRES.map((m) => ({
    mois: m,
    entrees: entreesParMois.get(m) ?? 0,
    sorties: sortiesParMois.get(m) ?? 0,
  }));

  const moisTitre = moisFiltre ?? "Tous les mois";
  const dateExport = new Date().toLocaleDateString("fr-FR");
  const lignesExport = depensesKpi.map((d) => ({
    Date: formaterDateCourt(d.date_depense),
    Catégorie: d.categories_depenses?.nom ?? "—",
    Libellé: d.libelle,
    Montant: Number(d.montant),
  }));

  const columns: DataTableColumn<DepenseRow>[] = [
    { key: "date", label: "Date", render: (d) => formaterDateCourt(d.date_depense) },
    { key: "categorie", label: "Catégorie", render: (d) => d.categories_depenses?.nom ?? "—" },
    { key: "libelle", label: "Libellé", render: (d) => d.libelle },
    { key: "montant", label: "Montant", render: (d) => `${Number(d.montant).toLocaleString("fr-FR")} F` },
    {
      key: "actions",
      label: "Actions",
      render: (d) => (
        <div className={`flex flex-wrap gap-2 ${ACTIONS_HOVER_REVEAL}`}>
          <ModifierDepenseDialog
            depenseId={d.id}
            initialCategorieId={d.categorie_id}
            initialLibelle={d.libelle}
            initialMontant={Number(d.montant)}
            initialDateDepense={d.date_depense}
            categoriesInitiales={categories ?? []}
          />
          <SupprimerDepenseButton depenseId={d.id} libelle={d.libelle} />
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Comptabilité"
        subtitle="Vue consolidée entrées / sorties (rémunérations professeurs, récompenses élèves, dépenses annexes)"
        actions={
          <>
            <NouvelleDepenseDialog categoriesInitiales={categories ?? []} anneeScolaireId={anneeSelectionnee.id} />
            <ExporterExcelButton
              titre={`Dépenses annexes — ${anneeSelectionnee.libelle} — ${moisTitre} — ${dateExport}`}
              lignes={lignesExport}
              nomFichier={`Depenses_annexes_${moisTitre}_${dateExport}`.replace(/\s+/g, "_")}
              nomFeuille="Dépenses"
            />
          </>
        }
      />

      <form method="get" className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-3 max-w-xl">
        <select
          name="annee_id"
          defaultValue={anneeSelectionnee.id}
          className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs sm:text-sm bg-white focus:outline-none focus:ring-1 focus:ring-primary truncate"
        >
          {anneesList.map((a) => (
            <option key={a.id} value={a.id}>
              {a.libelle}
            </option>
          ))}
        </select>
        <select
          name="mois"
          defaultValue={searchParams.mois ?? ""}
          className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs sm:text-sm bg-white focus:outline-none focus:ring-1 focus:ring-primary truncate"
        >
          <option value="">Tous les mois</option>
          {MOIS_SCOLAIRES.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
        <AutoSubmitOnChange />
      </form>

      <div className="grid sm:grid-cols-2 gap-4 mb-6">
        <KpiCard
          icon={Wallet}
          label="Caisse courante"
          value={`${soldeCaisseCourante.toLocaleString("fr-FR")} F`}
          subtitle="Trésorerie disponible du groupe"
        />
        <KpiCard
          icon={GraduationCap}
          label="Caisse Prof"
          value={`${soldeCaisseProf.toLocaleString("fr-FR")} F`}
          subtitle="Fonds réservé aux rémunérations des enseignants"
        />
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 p-6 mb-6 max-w-md">
        <h2 className="text-sm font-semibold text-gray-700 mb-4">Synthèse</h2>
        <div className="space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-gray-500">Entrées</span>
            <span className="font-semibold text-gray-900">{totalEntrees.toLocaleString("fr-FR")} F</span>
          </div>
          <div className="flex justify-between pl-4">
            <span className="text-gray-400">Paiements TD</span>
            <span className="text-gray-600">{totalPaiementsTd.toLocaleString("fr-FR")} F</span>
          </div>
          <div className="flex justify-between pl-4">
            <span className="text-gray-400">Pénalités de réinscription</span>
            <span className="text-gray-600">{totalPenalites.toLocaleString("fr-FR")} F</span>
          </div>
          <div className="flex justify-between pl-4">
            <span className="text-gray-400">Rémunérations professeurs</span>
            <span className="text-gray-600">{totalRemunerations.toLocaleString("fr-FR")} F</span>
          </div>
          <div className="flex justify-between pl-4">
            <span className="text-gray-400">Récompenses élèves</span>
            <span className="text-gray-600">{totalRecompensesEleves.toLocaleString("fr-FR")} F</span>
          </div>
          <div className="flex justify-between pl-4">
            <span className="text-gray-400">Dépenses annexes</span>
            <span className="text-gray-600">{totalDepensesAnnexes.toLocaleString("fr-FR")} F</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-500">Total sorties</span>
            <span className="font-semibold text-gray-900">{totalSorties.toLocaleString("fr-FR")} F</span>
          </div>
          <div className="flex justify-between border-t border-gray-100 pt-2 mt-2">
            <span className="font-bold text-gray-900">Résultat net</span>
            <span className={`font-bold ${resultatNet >= 0 ? "text-primary" : "text-red-600"}`}>
              {resultatNet.toLocaleString("fr-FR")} F
            </span>
          </div>
        </div>
      </div>

      <div className="mb-6">
        <EntreesSortiesChart data={donneesMensuelles} />
      </div>

      <h2 className="text-sm font-semibold text-gray-700 mb-3">Dépenses annexes</h2>
      {(() => {
        const mobileCard: MobileCardConfig<DepenseRow> = {
          badge: (d) =>
            d.categories_depenses?.nom ? (
              <span className="text-xs bg-gray-100 text-gray-700 px-2 py-0.5 rounded-full font-medium">
                {d.categories_depenses.nom}
              </span>
            ) : null,
          title: (d) => <span>{d.libelle}</span>,
          topRight: (d) => (
            <span className="font-semibold text-gray-900 text-xs sm:text-sm">
              {Number(d.montant).toLocaleString("fr-FR")} F
            </span>
          ),
          subtitle: (d) => (
            <span>Engagée le {formaterDateCourt(d.date_depense)}</span>
          ),
          actions: (d) => (
            <div className="flex flex-wrap gap-1.5 justify-end">
              <ModifierDepenseDialog
                depenseId={d.id}
                initialCategorieId={d.categorie_id}
                initialLibelle={d.libelle}
                initialMontant={Number(d.montant)}
                initialDateDepense={d.date_depense}
                categoriesInitiales={categories ?? []}
              />
              <SupprimerDepenseButton depenseId={d.id} libelle={d.libelle} />
            </div>
          ),
        };

        return (
          <DataTable
            columns={columns}
            rows={depensesKpi}
            rowKey={(d) => d.id}
            mobileCard={mobileCard}
            emptyState={<EmptyState icon={Receipt} title="Aucune dépense" description="Ajoutez la première dépense annexe." />}
          />
        );
      })()}
    </div>
  );
}
