import { describe, it, expect, vi } from "vitest";
import { GEMINI_TOOL_DECLARATIONS, executeToolCall } from "./tools";
import type { UserScope } from "@/lib/auth-scope";
import type { SupabaseClient } from "@supabase/supabase-js";
import { chargerDonneesComptables } from "@/lib/comptabilite";

vi.mock("@/lib/comptabilite", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/comptabilite")>();
  return { ...original, chargerDonneesComptables: vi.fn() };
});

describe("Agent IA — Outils de Lecture Seule", () => {
  it("déclare bien les 8 outils de consultation autorisés", () => {
    const names = GEMINI_TOOL_DECLARATIONS.map((t) => t.name);
    expect(names).toContain("rechercher_eleves");
    expect(names).toContain("get_fiche_eleve");
    expect(names).toContain("get_etat_paiements_et_recouvrement");
    expect(names).toContain("get_bilan_comptable");
    expect(names).toContain("get_synthese_presences");
    expect(names).toContain("get_performances_pedagogiques");
    expect(names).toContain("get_planning_td");
    expect(names).toContain("get_regles_metier_gsr");
    expect(names.length).toBe(8);
  });

  describe("get_regles_metier_gsr", () => {
    const fakeScope: UserScope = {
      userId: "11111111-1111-1111-1111-111111111111",
      username: "coord",
      role: "coordonnateur",
      siteId: null,
      siteIds: [],
      isGlobal: true,
    };
    const fakeSupabase = {} as any;

    it("retourne l'explication sur les suspensions", async () => {
      const res = await executeToolCall("get_regles_metier_gsr", { sujet: "suspension" }, {
        supabase: fakeSupabase,
        scope: fakeScope,
      });
      expect(res.sujet).toBe("suspension");
      expect(res.explication.toLowerCase()).toContain("suspension automatique");
    });

    it("retourne l'explication sur les paiements et les 8 mois", async () => {
      const res = await executeToolCall("get_regles_metier_gsr", { sujet: "paiements" }, {
        supabase: fakeSupabase,
        scope: fakeScope,
      });
      expect(res.explication).toContain("Octobre à Mai");
    });

    it("retourne l'explication sur la règle A du TD", async () => {
      const res = await executeToolCall("get_regles_metier_gsr", { sujet: "td" }, {
        supabase: fakeSupabase,
        scope: fakeScope,
      });
      expect(res.explication).toContain("Règle A");
    });
  });

  describe("Contrôle d'accès et sécurité des scopes", () => {
    it("refuse get_bilan_comptable pour un superviseur", async () => {
      const supScope: UserScope = {
        userId: "22222222-2222-2222-2222-222222222222",
        username: "superviseur1",
        role: "superviseur",
        siteId: null,
        siteIds: [1],
        isGlobal: false,
      };

      const res = await executeToolCall("get_bilan_comptable", {}, {
        supabase: {} as any,
        scope: supScope,
      });

      expect(res.error).toContain("Accès refusé");
      expect(res.error).toContain("réservée au Coordonnateur et au Comptable");
    });

    it("rejette une recherche d'élèves vide ou de moins de 2 caractères", async () => {
      const res = await executeToolCall("rechercher_eleves", { query: "a" }, {
        supabase: {} as any,
        scope: {
          userId: "11111111-1111-1111-1111-111111111111",
          username: "coord",
          role: "coordonnateur",
          siteId: null,
          siteIds: [],
          isGlobal: true,
        },
      });

      expect(res.error).toContain("au moins 2 caractères");
    });

    it("refuse get_fiche_eleve si l'élève est sur un site hors du scope du superviseur", async () => {
      const supScope: UserScope = {
        userId: "22222222-2222-2222-2222-222222222222",
        username: "superviseur1",
        role: "superviseur",
        siteId: null,
        siteIds: [1], // assigné au site 1 uniquement
        isGlobal: false,
      };

      const mockSupabase = {
        from: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({
                data: {
                  id: 99,
                  matricule: "A10260099",
                  nom: "TEST",
                  prenoms: "Jean",
                  classes: {
                    site_id: 2, // site 2 != site 1
                    nom_classe: "3ème",
                    sites: { nom_site: "Akpakpa" },
                  },
                },
                error: null,
              }),
            }),
          }),
        }),
      } as any;

      const res = await executeToolCall("get_fiche_eleve", { eleve_id: 99 }, {
        supabase: mockSupabase,
        scope: supScope,
      });

      expect(res.error).toContain("Accès refusé");
      expect(res.error).toContain("périmètre assigné");
    });

    it("retourne une erreur pour un outil inconnu", async () => {
      const res = await executeToolCall("supprimer_base_de_donnees", {}, {
        supabase: {} as any,
        scope: {
          userId: "11111111-1111-1111-1111-111111111111",
          username: "coord",
          role: "coordonnateur",
          siteId: null,
          siteIds: [],
          isGlobal: true,
        },
      });

      expect(res.error).toContain("Outil inconnu");
    });
  });
  describe("get_bilan_comptable — mêmes chiffres que la page Comptabilité", () => {
    const coordScope: UserScope = {
      userId: "11111111-1111-1111-1111-111111111111",
      username: "coord",
      role: "coordonnateur",
      siteId: null,
      siteIds: [],
      isGlobal: true,
    };

    function fauxAdmin() {
      return {
        from: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            order: vi.fn().mockResolvedValue({
              data: [
                { id: 2, libelle: "2026-2027", statut: "en_cours", date_debut: "2026-10-01", date_fin: "2027-05-31" },
                { id: 1, libelle: "2025-2026", statut: "cloturee", date_debut: "2025-10-01", date_fin: "2026-05-31" },
              ],
              error: null,
            }),
          }),
        }),
      } as unknown as SupabaseClient;
    }

    it("passe par le client service-role, l'année en cours, et renvoie les deux caisses", async () => {
      // 1er appel : année en cours (bilan) — 2e appel : cumul toutes années (caisses).
      vi.mocked(chargerDonneesComptables)
        .mockResolvedValueOnce({
          paiements: [{ montant_paye: 30000, mois_souscription: "Octobre" }],
          penalites: [{ montant: 500, date_paiement: "2026-11-02" }],
          depenses: [
            { id: 1, categorie_id: 1, libelle: "Craie", montant: 2000, date_depense: "2026-11-03", categories_depenses: { nom: "Fournitures" } },
          ],
          recompenses: [{ montant: 500, mois: "Novembre" }],
          creneauxRemuneres: [{ creneauId: 1, professeurId: 1, classeId: 1, semaineId: 1, dateTd: "2026-11-10", montant: 8000 }],
          retraitsPayes: [{ montant_demande: 5000, date_paiement: "2026-11-29T10:00:00+00:00", date_demande: null }],
        })
        .mockResolvedValueOnce({
          // Année précédente : 100 000 F encaissés, 10 000 F de TD dus, payés en octobre de la nouvelle année.
          paiements: [
            { montant_paye: 100000, mois_souscription: "Mai" },
            { montant_paye: 30000, mois_souscription: "Octobre" },
          ],
          penalites: [{ montant: 500, date_paiement: "2026-11-02" }],
          depenses: [
            { id: 1, categorie_id: 1, libelle: "Craie", montant: 2000, date_depense: "2026-11-03", categories_depenses: { nom: "Fournitures" } },
          ],
          recompenses: [{ montant: 500, mois: "Novembre" }],
          creneauxRemuneres: [
            { creneauId: 9, professeurId: 1, classeId: 1, semaineId: 9, dateTd: "2026-05-20", montant: 10000 },
            { creneauId: 1, professeurId: 1, classeId: 1, semaineId: 1, dateTd: "2026-11-10", montant: 8000 },
          ],
          retraitsPayes: [
            { montant_demande: 10000, date_paiement: "2026-10-28T10:00:00+00:00", date_demande: null },
            { montant_demande: 5000, date_paiement: "2026-11-29T10:00:00+00:00", date_demande: null },
          ],
        });
      const admin = fauxAdmin();
      const creerClientServiceRole = vi.fn().mockReturnValue(admin);

      const res = await executeToolCall("get_bilan_comptable", {}, {
        supabase: {} as unknown as SupabaseClient,
        scope: coordScope,
        creerClientServiceRole,
      });

      expect(creerClientServiceRole).toHaveBeenCalledOnce();
      expect(vi.mocked(chargerDonneesComptables)).toHaveBeenCalledWith(admin, expect.objectContaining({ id: 2 }));
      expect(vi.mocked(chargerDonneesComptables)).toHaveBeenCalledWith(admin);
      expect(res.annee_scolaire).toBe("2026-2027");
      expect(res.total_entrees_fcfa).toBe(30500);
      expect(res.total_penalites_reinscription_fcfa).toBe(500);
      expect(res.total_remunerations_td_fcfa).toBe(8000);
      expect(res.total_sorties_fcfa).toBe(10500);
      expect(res.resultat_net_fcfa).toBe(20000);
      // Caisses = cumul : 130 500 − (18 000 + 2 000 + 500) ; Prof = 18 000 − 15 000.
      expect(res.caisse_courante_fcfa).toBe(110000);
      expect(res.caisse_prof_fcfa).toBe(3000);
      expect(res.depenses_par_categorie).toEqual({ Fournitures: 2000 });
    });

    it("n'instancie jamais le client service-role pour un rôle refusé", async () => {
      const creerClientServiceRole = vi.fn();
      const res = await executeToolCall("get_bilan_comptable", {}, {
        supabase: {} as unknown as SupabaseClient,
        scope: { ...coordScope, role: "superviseur", isGlobal: false, siteIds: [1] },
        creerClientServiceRole,
      });
      expect(res.error).toContain("Accès refusé");
      expect(creerClientServiceRole).not.toHaveBeenCalled();
    });
  });
});
