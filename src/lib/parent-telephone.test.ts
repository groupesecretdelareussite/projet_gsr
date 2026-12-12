import { describe, it, expect } from "vitest";
import { contactReference, numerosCorrespondent, indiceTelephone } from "./parent-telephone";

describe("contactReference — contact parent 1, à défaut contact parent 2", () => {
  it("prend le contact 1 s'il existe", () => {
    expect(contactReference("+2290197921781", "+2290166000000")).toBe("+2290197921781");
  });
  it("prend le contact 2 si le contact 1 est vide", () => {
    expect(contactReference(null, "+2290166000000")).toBe("+2290166000000");
    expect(contactReference("  ", "+2290166000000")).toBe("+2290166000000");
  });
  it("aucun numéro enregistré", () => {
    expect(contactReference(null, null)).toBeNull();
    expect(contactReference("", "")).toBeNull();
  });
});

describe("numerosCorrespondent", () => {
  const enregistre = "+2290197921781";
  it("accepte avec ou sans indicatif, avec espaces, tirets ou 00229", () => {
    expect(numerosCorrespondent(enregistre, "+229 01 97 92 17 81")).toBe(true);
    expect(numerosCorrespondent(enregistre, "0197921781")).toBe(true);
    expect(numerosCorrespondent(enregistre, "01-97-92-17-81")).toBe(true);
    expect(numerosCorrespondent(enregistre, "00229 01 97 92 17 81")).toBe(true);
  });
  it("refuse un autre numéro, un numéro partiel ou vide", () => {
    expect(numerosCorrespondent(enregistre, "0197921782")).toBe(false);
    expect(numerosCorrespondent(enregistre, "0197")).toBe(false);
    expect(numerosCorrespondent(enregistre, "")).toBe(false);
    expect(numerosCorrespondent(null, "0197921781")).toBe(false);
    // Le seul indice ne suffit jamais.
    expect(numerosCorrespondent(enregistre, "01 97 •• •• ••")).toBe(false);
  });
  it("numéro étranger : l'indicatif est requis", () => {
    expect(numerosCorrespondent("+33612345678", "+33 6 12 34 56 78")).toBe(true);
    expect(numerosCorrespondent("+33612345678", "0612345678")).toBe(false);
  });
});

describe("indiceTelephone — 4 premiers chiffres, le reste masqué", () => {
  it("numéro béninois : sans indicatif, par paires", () => {
    expect(indiceTelephone("+2290197921781")).toBe("01 97 •• •• ••");
  });
  it("ne révèle jamais plus de 4 chiffres", () => {
    expect((indiceTelephone("+2290197921781") ?? "").replace(/\D/g, "")).toHaveLength(4);
  });
  it("numéro étranger : préfixé du +", () => {
    expect(indiceTelephone("+33612345678")).toBe("+33 61 •• •• •• •");
  });
  it("numéro absent ou trop court", () => {
    expect(indiceTelephone(null)).toBeNull();
    expect(indiceTelephone("123")).toBeNull();
  });
});
