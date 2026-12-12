import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

/**
 * Revue de sécurité 2026-12-01 — faille C2 (CRITIQUE) : contrôle de rôle des
 * fonctions SQL SECURITY DEFINER contournable par un appel anonyme.
 *
 *   IF (SELECT role FROM public.users WHERE id = auth.uid()) != 'coordonnateur'
 *
 * vaut NULL (et non TRUE) quand auth.uid() ne correspond à aucune fiche staff
 * (appel anonyme, compte Supabase sans fiche) : le RAISE est sauté. Toute
 * migration à partir de 037 doit utiliser public.est_coordonnateur_actif()
 * (EXISTS, jamais NULL) et retirer le droit d'exécution à PUBLIC/anon.
 */

const dossierSql = join(process.cwd(), "sql");
const migrations = readdirSync(dossierSql)
  .filter((f) => /^\d{3}_.*\.sql$/.test(f))
  .sort();
const lire = (f: string) => readFileSync(join(dossierSql, f), "utf8");
/** Code SQL sans les commentaires `--` (qui peuvent citer le motif fautif). */
const sansCommentaires = (sql: string) => sql.replace(/--.*$/gm, "");

/** Comparaison d'un rôle lu par sous-requête avec != / <> : piège NULL. */
const CONTROLE_PIEGE_NULL = /\(\s*select\s+role\s+from\s+public\.users\s+where\s+id\s*=\s*auth\.uid\(\)\s*\)\s*(!=|<>)/i;

describe("Fonctions SQL : contrôle de rôle sans piège NULL (C2)", () => {
  it("le motif fautif est bien détecté (anciennes migrations)", () => {
    expect(sansCommentaires(lire("028_securite_fonctions_search_path.sql"))).toMatch(CONTROLE_PIEGE_NULL);
  });

  it("aucune migration à partir de 034 n'utilise le contrôle contournable", () => {
    const recentes = migrations.filter((f) => Number(f.slice(0, 3)) >= 34);
    expect(recentes.length).toBeGreaterThanOrEqual(4);
    for (const f of recentes) {
      expect(sansCommentaires(lire(f)), f).not.toMatch(CONTROLE_PIEGE_NULL);
    }
  });

  const sql037 = lire("037_fonctions_controle_role.sql");

  it("037 : est_coordonnateur_actif() repose sur EXISTS (jamais NULL)", () => {
    expect(sql037).toMatch(/CREATE OR REPLACE FUNCTION public\.est_coordonnateur_actif\(\)[\s\S]*?SELECT EXISTS \([\s\S]*?id = auth\.uid\(\) AND role = 'coordonnateur' AND actif = true/);
  });

  it.each([
    "public.assigner_sites_superviseur(uuid, integer[])",
    "public.valider_fin_annee(text, date, date)",
    "td.arbitrer_creneau(integer, integer)",
    "td.affecter_directement_creneau(integer, integer)",
  ])("037 : %s — garde corrigée et plus exécutable par anon", (signature) => {
    const nom = signature.slice(0, signature.indexOf("("));
    const echappe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const corps = sql037.match(new RegExp(`CREATE OR REPLACE FUNCTION ${echappe(nom)}\\([\\s\\S]*?\\n\\$\\$;`));
    expect(corps, `${nom} redéfinie dans 037`).not.toBeNull();
    expect(corps![0]).toMatch(/IF NOT public\.est_coordonnateur_actif\(\) THEN\s+RAISE EXCEPTION 'Non autorisé : réservé au coordonnateur';/);
    expect(sql037).toContain(`REVOKE EXECUTE ON FUNCTION ${signature} FROM PUBLIC, anon;`);
  });

  it("037 : enregistrer_paiement_atomique réservée au serveur (service_role)", () => {
    expect(sql037).toContain(
      "REVOKE EXECUTE ON FUNCTION public.enregistrer_paiement_atomique(integer, text, numeric, date, text, uuid) FROM PUBLIC, anon, authenticated;"
    );
    expect(sql037).toContain(
      "GRANT  EXECUTE ON FUNCTION public.enregistrer_paiement_atomique(integer, text, numeric, date, text, uuid) TO service_role;"
    );
  });

  it("034 utilise la même garde et déclare 037 en prérequis", () => {
    const sql034 = lire("034_mfa_aal2_obligatoire.sql");
    expect(sql034.match(/IF NOT public\.est_coordonnateur_actif\(\) THEN/g)?.length).toBe(4);
    expect(sql034).toMatch(/PRÉREQUIS : sql\/037/);
  });
});

describe("enregistrer_paiement_atomique n'est appelée que par le client service-role", () => {
  it("aucun appel avec la session utilisateur", () => {
    const source = readFileSync(join(process.cwd(), "src/actions/paiements.ts"), "utf8");
    const appels = [...source.matchAll(/(\w+)\.rpc\("enregistrer_paiement_atomique"/g)].map((m) => m[1]);
    expect(appels.length).toBeGreaterThan(0);
    for (const client of appels) expect(client).toBe("supabaseAdmin");
  });
});
