import { describe, it, expect, vi, beforeEach } from "vitest";
import { messageErreurPublic, MESSAGE_ERREUR_TECHNIQUE } from "./erreurs";

/** Audit sécurité 2026-11-30 (F2) — pas de message brut de la base vers le navigateur. */

/** Même forme que PostgrestError (supabase-js). */
function erreurPostgrest(code: string, message: string) {
  return Object.assign(new Error(message), { name: "PostgrestError", code, details: "Key (matricule)=(L-2026-0001) already exists.", hint: null });
}

/** Même forme que AuthError (supabase-js). */
function erreurAuth(code: string | undefined, message: string) {
  return Object.assign(new Error(message), { name: "AuthApiError", __isAuthError: true, status: 422, code });
}

/** Même forme que StorageError (supabase-js). */
function erreurStorage(statusCode: string, message: string) {
  return Object.assign(new Error(message), { name: "StorageApiError", __isStorageError: true, status: Number(statusCode), statusCode });
}

describe("messageErreurPublic", () => {
  let journal: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    journal = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("conserve les messages métier SQL (RAISE EXCEPTION, code P0001) sans les journaliser", () => {
    const err = erreurPostgrest("P0001", "Ce professeur est déjà validé sur un créneau qui chevauche celui-ci.");
    expect(messageErreurPublic(err, "test")).toBe("Ce professeur est déjà validé sur un créneau qui chevauche celui-ci.");
    expect(journal).not.toHaveBeenCalled();
  });

  it("conserve les erreurs levées par notre propre code", () => {
    expect(messageErreurPublic(new Error("Double authentification requise"), "test")).toBe("Double authentification requise");
    expect(journal).not.toHaveBeenCalled();
  });

  it.each([
    ["23505", 'duplicate key value violates unique constraint "comptes_parents_matricule_key"', "Cet élément existe déjà (doublon)."],
    ["23503", 'insert or update on table "paiements" violates foreign key constraint "paiements_eleve_id_fkey"', "Opération impossible"],
    ["42501", 'new row violates row-level security policy for table "notes"', "Action non autorisée."],
    ["23514", 'new row for relation "td_demandes" violates check constraint "montant_min"', "Une valeur saisie n'est pas acceptée."],
  ])("traduit le code %s sans rien révéler de la base", (code, brut, attendu) => {
    const msg = messageErreurPublic(erreurPostgrest(code, brut), "test");
    expect(msg).toContain(attendu);
    expect(msg).not.toMatch(/constraint|relation|table|policy|"|_/);
    // Le détail complet reste dans les journaux serveur.
    expect(journal).toHaveBeenCalledWith("[test]", expect.objectContaining({ message: brut }));
  });

  it("remplace toute erreur inconnue par le message générique (ou le repli fourni)", () => {
    const err = erreurPostgrest("42703", "column comptes_parents.telephone_verifie does not exist");
    expect(messageErreurPublic(err, "test")).toBe(MESSAGE_ERREUR_TECHNIQUE);
    expect(messageErreurPublic(err, "test", "Erreur lors de l'enregistrement.")).toBe("Erreur lors de l'enregistrement.");
  });

  it("ne laisse pas passer une panne réseau (TypeError, ou PostgrestError à code vide)", () => {
    expect(messageErreurPublic(new TypeError("fetch failed"), "test")).toBe(MESSAGE_ERREUR_TECHNIQUE);
    expect(messageErreurPublic(erreurPostgrest("", "FetchError: getaddrinfo ENOTFOUND pqnszrnxlwipqhcwqwhd.supabase.co"), "test")).toBe(MESSAGE_ERREUR_TECHNIQUE);
  });

  it("traite une erreur relancée par lireParLots (Error + code) comme une erreur base", () => {
    const err = Object.assign(new Error('relation "td.creneaux" does not exist'), { code: "42P01" });
    expect(messageErreurPublic(err, "test")).toBe(MESSAGE_ERREUR_TECHNIQUE);
  });

  it("traduit les erreurs Supabase Auth connues, masque les autres", () => {
    expect(messageErreurPublic(erreurAuth("same_password", "New password should be different from the old password."), "test")).toBe(
      "Le nouveau mot de passe doit être différent de l'ancien."
    );
    expect(messageErreurPublic(erreurAuth("email_exists", "A user with this email address has already been registered"), "test")).toBe(
      "Cette adresse e-mail est déjà utilisée."
    );
    expect(messageErreurPublic(erreurAuth(undefined, "Database error saving new user"), "test")).toBe(MESSAGE_ERREUR_TECHNIQUE);
  });

  it("traduit les erreurs Storage connues, masque les autres", () => {
    expect(messageErreurPublic(erreurStorage("413", "Payload too large"), "test")).toBe("Fichier trop volumineux.");
    expect(messageErreurPublic(erreurStorage("400", 'new row violates row-level security policy for table "objects"'), "test")).toBe(MESSAGE_ERREUR_TECHNIQUE);
  });

  it("gère null / undefined / valeurs non objet avec le repli", () => {
    expect(messageErreurPublic(null, "test", "Échec de création de la classe")).toBe("Échec de création de la classe");
    expect(messageErreurPublic(undefined, "test")).toBe(MESSAGE_ERREUR_TECHNIQUE);
    expect(messageErreurPublic("boom", "test")).toBe(MESSAGE_ERREUR_TECHNIQUE);
  });
});
