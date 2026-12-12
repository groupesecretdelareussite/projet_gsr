import { describe, it, expect } from "vitest";
import {
  lireClaimsSession,
  evaluerEtat2FA,
  doitReactiver2FA,
  estSessionDeRecuperation,
  DRAPEAU_REACTIVER_2FA,
} from "./mfa-aal";

/** Jeton factice (la signature n'est jamais vérifiée ici : c'est le rôle de getUser()). */
function jeton(payload: Record<string, unknown>): string {
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "HS256", typ: "JWT" })}.${b64(payload)}.signature`;
}

const facteurVerifie = { id: "f1", status: "verified", factor_type: "totp" } as never;
const facteurNonVerifie = { id: "f2", status: "unverified", factor_type: "totp" } as never;

describe("lireClaimsSession", () => {
  it("lit aal et les méthodes amr (objets ou chaînes)", () => {
    const t = jeton({ aal: "aal2", amr: [{ method: "password", timestamp: 1 }, { method: "totp", timestamp: 2 }] });
    expect(lireClaimsSession(t)).toEqual({ aal: "aal2", methodes: ["password", "totp"] });
    expect(lireClaimsSession(jeton({ aal: "aal1", amr: ["recovery"] })).methodes).toEqual(["recovery"]);
  });

  it("jeton absent ou illisible : aucun niveau", () => {
    expect(lireClaimsSession(undefined)).toEqual({ aal: null, methodes: [] });
    expect(lireClaimsSession("pas-un-jwt")).toEqual({ aal: null, methodes: [] });
    expect(lireClaimsSession("a.%%%.c")).toEqual({ aal: null, methodes: [] });
  });
});

describe("evaluerEtat2FA — règle d'accès", () => {
  it("compte SANS 2FA : le mot de passe seul (AAL1) suffit", () => {
    const e = evaluerEtat2FA({ factors: [] }, jeton({ aal: "aal1" }));
    expect(e.a2FAActive).toBe(false);
    expect(e.verificationRequise).toBe(false);
  });

  it("un facteur non vérifié (activation abandonnée) ne compte pas comme 2FA active", () => {
    expect(evaluerEtat2FA({ factors: [facteurNonVerifie] }, jeton({ aal: "aal1" })).verificationRequise).toBe(false);
  });

  it("compte AVEC 2FA en AAL1 (mot de passe seul) : accès refusé", () => {
    const e = evaluerEtat2FA({ factors: [facteurVerifie] }, jeton({ aal: "aal1" }));
    expect(e.a2FAActive).toBe(true);
    expect(e.verificationRequise).toBe(true);
  });

  it("compte AVEC 2FA en AAL2 (code TOTP validé) : accès autorisé", () => {
    expect(evaluerEtat2FA({ factors: [facteurVerifie] }, jeton({ aal: "aal2" })).verificationRequise).toBe(false);
  });

  it("compte AVEC 2FA et jeton illisible : refusé par défaut", () => {
    expect(evaluerEtat2FA({ factors: [facteurVerifie] }, undefined).verificationRequise).toBe(true);
  });
});

describe("doitReactiver2FA", () => {
  it("vrai après un code de secours (drapeau posé, plus aucun facteur actif)", () => {
    expect(doitReactiver2FA({ app_metadata: { [DRAPEAU_REACTIVER_2FA]: true }, factors: [] })).toBe(true);
  });

  it("faux dès qu'un facteur est de nouveau vérifié, ou sans drapeau", () => {
    expect(doitReactiver2FA({ app_metadata: { [DRAPEAU_REACTIVER_2FA]: true }, factors: [facteurVerifie] })).toBe(false);
    expect(doitReactiver2FA({ app_metadata: {}, factors: [] })).toBe(false);
    expect(doitReactiver2FA({ app_metadata: { [DRAPEAU_REACTIVER_2FA]: false }, factors: [] })).toBe(false);
  });
});

describe("estSessionDeRecuperation", () => {
  it("reconnaît une session ouverte par lien e-mail de réinitialisation", () => {
    expect(estSessionDeRecuperation(evaluerEtat2FA({ factors: [facteurVerifie] }, jeton({ aal: "aal1", amr: [{ method: "recovery" }] })))).toBe(true);
    expect(estSessionDeRecuperation(evaluerEtat2FA({ factors: [facteurVerifie] }, jeton({ aal: "aal1", amr: [{ method: "otp" }] })))).toBe(true);
  });

  it("refuse une session ouverte avec le mot de passe seul", () => {
    expect(estSessionDeRecuperation(evaluerEtat2FA({ factors: [facteurVerifie] }, jeton({ aal: "aal1", amr: [{ method: "password" }] })))).toBe(false);
  });
});
