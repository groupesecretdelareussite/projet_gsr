import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/supabase/admin", () => ({ createServiceRoleClient: vi.fn() }));
vi.mock("@/lib/session-parent", () => ({ getParentSession: vi.fn() }));
vi.mock("@/lib/brute-force", () => ({
  tropDeTentatives: vi.fn().mockResolvedValue(false),
  enregistrerTentative: vi.fn().mockResolvedValue(undefined),
  extraireIpClient: vi.fn().mockResolvedValue("127.0.0.1"),
}));
vi.mock("bcryptjs", () => ({
  default: { hash: vi.fn(async () => "hash"), compare: vi.fn(async (a: string) => a === "bon-mot-de-passe") },
}));

import { createServiceRoleClient } from "@/lib/supabase/admin";
import { getParentSession } from "@/lib/session-parent";
import { enregistrerTentative, tropDeTentatives } from "@/lib/brute-force";
import {
  creerCompteParent,
  obtenirIndiceCreationCompte,
  verifierTelephoneParent,
  connexionParent,
} from "./auth-parent";

const ELEVE = { id: 1, contact_parent: "+2290197921781", contact_parent_2: "+2290166000000" };

/** Faux client service-role : `eleves` et `comptes_parents` configurables. */
function admin(opts: { eleve?: object | null; compte?: object | null }) {
  const insert = vi.fn().mockResolvedValue({ error: null });
  const updateEq = vi.fn().mockResolvedValue({ error: null });
  const update = vi.fn(() => ({ eq: updateEq }));
  const client = {
    from: vi.fn((table: string) => ({
      select: () => ({
        eq: () => ({
          maybeSingle: vi.fn().mockResolvedValue({ data: table === "eleves" ? (opts.eleve ?? null) : (opts.compte ?? null) }),
        }),
      }),
      insert,
      update,
    })),
  };
  vi.mocked(createServiceRoleClient).mockReturnValue(client as never);
  return { insert, update };
}

function session(data: { matricule?: string; telephoneVerifie?: boolean } = {}) {
  const s = { ...data, save: vi.fn() };
  vi.mocked(getParentSession).mockResolvedValue(s as never);
  return s;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(tropDeTentatives).mockResolvedValue(false);
});

describe("creerCompteParent — validation du mot de passe (§9)", () => {
  it.each(["", "court", "1234567"])("refuse un mot de passe de moins de 8 caractères : %j", async (motDePasse) => {
    const result = await creerCompteParent({ matricule: "J07262625", telephone: "0197921781", motDePasse });
    expect(result.error).toBe("Le mot de passe doit contenir au moins 8 caractères");
  });
});

describe("Création de compte : le matricule seul ne suffit plus (E2)", () => {
  it("refuse un mauvais numéro, sans créer de compte, et compte l'échec", async () => {
    const { insert } = admin({ eleve: ELEVE, compte: null });
    session();
    const res = await creerCompteParent({ matricule: "j07262625", telephone: "0197000000", motDePasse: "motdepasse" });
    expect(res.error).toMatch(/ne correspond pas/);
    expect(insert).not.toHaveBeenCalled();
    expect(enregistrerTentative).toHaveBeenCalledWith(expect.anything(), "J07262625", "parent", false, "127.0.0.1");
  });

  it("accepte le bon numéro (contact 1) et marque le compte vérifié", async () => {
    const { insert } = admin({ eleve: ELEVE, compte: null });
    const s = session();
    const res = await creerCompteParent({ matricule: "J07262625", telephone: "+229 01 97 92 17 81", motDePasse: "motdepasse" });
    expect(res).toEqual({});
    expect(insert).toHaveBeenCalledWith({ matricule: "J07262625", mot_de_passe: "hash", telephone_verifie: true });
    expect(s.telephoneVerifie).toBe(true);
  });

  it("le contact 2 n'est pas accepté quand le contact 1 existe", async () => {
    const { insert } = admin({ eleve: ELEVE, compte: null });
    session();
    expect((await creerCompteParent({ matricule: "J07262625", telephone: "0166000000", motDePasse: "motdepasse" })).error).toMatch(/ne correspond pas/);
    expect(insert).not.toHaveBeenCalled();
  });

  it("utilise le contact 2 quand le contact 1 est vide", async () => {
    const { insert } = admin({ eleve: { ...ELEVE, contact_parent: null }, compte: null });
    session();
    expect(await creerCompteParent({ matricule: "J07262625", telephone: "0166000000", motDePasse: "motdepasse" })).toEqual({});
    expect(insert).toHaveBeenCalled();
  });

  it("bloque après trop de tentatives", async () => {
    admin({ eleve: ELEVE, compte: null });
    vi.mocked(tropDeTentatives).mockResolvedValueOnce(true);
    expect((await creerCompteParent({ matricule: "J07262625", telephone: "0197921781", motDePasse: "motdepasse" })).error).toMatch(/Trop de tentatives/);
  });
});

describe("obtenirIndiceCreationCompte", () => {
  it("renvoie les 4 premiers chiffres seulement", async () => {
    admin({ eleve: ELEVE, compte: null });
    expect(await obtenirIndiceCreationCompte("j07262625")).toEqual({ indice: "01 97 •• •• ••" });
  });

  it("compte chaque demande, sous un identifiant distinct de la connexion", async () => {
    admin({ eleve: ELEVE, compte: null });
    await obtenirIndiceCreationCompte("J07262625");
    expect(enregistrerTentative).toHaveBeenCalledWith(expect.anything(), "indice:J07262625", "parent", false, "127.0.0.1");
  });

  it("message générique si matricule inconnu ou compte déjà existant", async () => {
    admin({ eleve: null });
    expect((await obtenirIndiceCreationCompte("X00000000")).error).toBe("Matricule introuvable ou un compte existe déjà");
    admin({ eleve: ELEVE, compte: { id: 3 } });
    const res = await obtenirIndiceCreationCompte("J07262625");
    expect(res.error).toBe("Matricule introuvable ou un compte existe déjà");
    expect(res.indice).toBeUndefined();
  });
});

describe("Comptes existants : vérification unique à la connexion", () => {
  it("un compte non vérifié ouvre une session NON vérifiée", async () => {
    admin({ compte: { mot_de_passe: "x", telephone_verifie: false } });
    const s = session();
    expect(await connexionParent("J07262625", "bon-mot-de-passe")).toEqual({});
    expect(s.matricule).toBe("J07262625");
    expect(s.telephoneVerifie).toBe(false);
  });

  it("un compte déjà vérifié ouvre une session vérifiée", async () => {
    admin({ compte: { mot_de_passe: "x", telephone_verifie: true } });
    const s = session();
    await connexionParent("J07262625", "bon-mot-de-passe");
    expect(s.telephoneVerifie).toBe(true);
  });

  it("verifierTelephoneParent : mauvais numéro refusé", async () => {
    const { update } = admin({ eleve: ELEVE });
    const s = session({ matricule: "J07262625", telephoneVerifie: false });
    expect((await verifierTelephoneParent("0197000000")).error).toMatch(/ne correspond pas/);
    expect(update).not.toHaveBeenCalled();
    expect(s.telephoneVerifie).toBe(false);
  });

  it("verifierTelephoneParent : bon numéro → compte et session vérifiés", async () => {
    const { update } = admin({ eleve: ELEVE });
    const s = session({ matricule: "J07262625", telephoneVerifie: false });
    expect(await verifierTelephoneParent("01 97 92 17 81")).toEqual({});
    expect(update).toHaveBeenCalledWith({ telephone_verifie: true });
    expect(s.telephoneVerifie).toBe(true);
    expect(s.save).toHaveBeenCalled();
  });

  it("verifierTelephoneParent : sans session, refus", async () => {
    admin({ eleve: ELEVE });
    session({});
    expect((await verifierTelephoneParent("0197921781")).error).toMatch(/Session expirée/);
  });
});
