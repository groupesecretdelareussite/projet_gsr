import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * Audit sécurité 2026-11-30 — faille E1 (contournement de la 2FA).
 * Chaque action 2FA sensible doit refuser une session AAL1 (mot de passe
 * seul) quand le compte a une 2FA active.
 */

const cookiesSet = vi.fn();
vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ set: cookiesSet, delete: vi.fn() })),
}));
vi.mock("@/lib/supabase/admin", () => ({ createServiceRoleClient: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/brute-force", () => ({
  tropDeTentatives: vi.fn().mockResolvedValue(false),
  enregistrerTentative: vi.fn().mockResolvedValue(undefined),
  extraireIpClient: vi.fn().mockResolvedValue("127.0.0.1"),
}));
vi.mock("@/lib/auth-scope", () => ({ getUserScope: vi.fn() }));
vi.mock("@/lib/mfa", () => ({
  genererLotCodesSecours: vi.fn(() => ["AAAA-1111", "BBBB-2222", "CCCC-3333", "DDDD-4444", "EEEE-5555"]),
  hacherCodeSecours: vi.fn(async (c: string) => `hash:${c}`),
  verifierCodeSecoursHash: vi.fn(async (c: string, h: string) => h === `hash:${c}`),
}));
// Client jetable utilisé pour re-vérifier le mot de passe sans toucher à la session.
const signInIsole = vi.fn();
vi.mock("@supabase/supabase-js", () => ({
  createClient: vi.fn(() => ({ auth: { signInWithPassword: signInIsole, signOut: vi.fn().mockResolvedValue({}) } })),
}));

import { createServiceRoleClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getUserScope } from "@/lib/auth-scope";
import {
  regenererMesCodesSecours,
  desactiverMonMfa,
  initierEnrolementMfa,
  verifierCodeSecours,
  prolongerSessionAdmin,
  definirNouveauMotDePasse,
  changerMonMotDePasse,
} from "./auth";
import { POST as mobileAuth } from "@/app/api/mobile-auth/route";

function jeton(payload: Record<string, unknown>): string {
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "HS256" })}.${b64(payload)}.sig`;
}

const FACTEUR = { id: "facteur-1", status: "verified", factor_type: "totp" };

/** Client de session : utilisateur avec ou sans 2FA, session AAL1 ou AAL2. */
function clientSession(opts: { a2FA: boolean; aal: "aal1" | "aal2"; amr?: string[]; appMetadata?: Record<string, unknown> }) {
  const user = {
    id: "user-1",
    email: "agent@gsr.test",
    factors: opts.a2FA ? [FACTEUR] : [],
    app_metadata: opts.appMetadata ?? {},
  };
  const auth = {
    getUser: vi.fn().mockResolvedValue({ data: { user } }),
    getSession: vi.fn().mockResolvedValue({
      data: { session: { access_token: jeton({ aal: opts.aal, amr: (opts.amr ?? ["password"]).map((m) => ({ method: m })) }) } },
    }),
    signInWithPassword: vi.fn(),
    updateUser: vi.fn().mockResolvedValue({ error: null }),
    signOut: vi.fn().mockResolvedValue({}),
    mfa: {
      listFactors: vi.fn().mockResolvedValue({ data: { totp: user.factors, all: user.factors } }),
      unenroll: vi.fn().mockResolvedValue({}),
      enroll: vi.fn().mockResolvedValue({ data: { id: "nouveau", totp: { qr_code: "<svg/>", secret: "S", uri: "u" } }, error: null }),
    },
  };
  vi.mocked(createClient).mockResolvedValue({ auth } as never);
  return auth;
}

function clientAdmin() {
  const insert = vi.fn().mockResolvedValue({ error: null });
  const deleteEq = vi.fn().mockResolvedValue({ error: null });
  const updateEq = vi.fn().mockResolvedValue({ error: null });
  const admin = {
    from: vi.fn(() => ({
      insert,
      delete: () => ({ eq: deleteEq }),
      update: () => ({ eq: updateEq }),
      select: () => ({
        eq: () => ({ eq: vi.fn().mockResolvedValue({ data: [{ id: 9, code_hash: "hash:AAAA-1111" }], error: null }) }),
      }),
    })),
    auth: {
      admin: {
        getUserById: vi.fn().mockResolvedValue({ data: { user: { id: "user-1", factors: [FACTEUR], app_metadata: { provider: "email" } } }, error: null }),
        updateUserById: vi.fn().mockResolvedValue({ error: null }),
        mfa: { deleteFactor: vi.fn().mockResolvedValue({ error: null }) },
      },
    },
  };
  vi.mocked(createServiceRoleClient).mockReturnValue(admin as never);
  return { admin, insert, deleteEq };
}

beforeEach(() => {
  vi.clearAllMocks();
  signInIsole.mockResolvedValue({ error: null });
});

describe("Actions 2FA : refus avec le mot de passe seul (AAL1) quand la 2FA est active", () => {
  it("regenererMesCodesSecours ne génère aucun code", async () => {
    clientSession({ a2FA: true, aal: "aal1" });
    const { insert } = clientAdmin();
    const res = await regenererMesCodesSecours("motdepasse");
    expect(res.error).toMatch(/double authentification/i);
    expect(res.backupCodes).toBeUndefined();
    expect(insert).not.toHaveBeenCalled();
  });

  it("desactiverMonMfa ne supprime rien", async () => {
    const auth = clientSession({ a2FA: true, aal: "aal1" });
    clientAdmin();
    expect((await desactiverMonMfa("motdepasse")).error).toMatch(/double authentification/i);
    expect(auth.mfa.unenroll).not.toHaveBeenCalled();
  });

  it("initierEnrolementMfa ne lie pas un nouveau téléphone", async () => {
    const auth = clientSession({ a2FA: true, aal: "aal1" });
    expect((await initierEnrolementMfa()).error).toMatch(/double authentification/i);
    expect(auth.mfa.enroll).not.toHaveBeenCalled();
  });

  it("changerMonMotDePasse refuse", async () => {
    const auth = clientSession({ a2FA: true, aal: "aal1" });
    expect((await changerMonMotDePasse("ancien", "nouveau-mdp")).error).toMatch(/double authentification/i);
    expect(auth.updateUser).not.toHaveBeenCalled();
  });
});

describe("Actions 2FA en session AAL2 : autorisées, sans remplacer la session", () => {
  it("regenererMesCodesSecours vérifie le mot de passe sur un client séparé", async () => {
    const auth = clientSession({ a2FA: true, aal: "aal2" });
    const { insert } = clientAdmin();
    const res = await regenererMesCodesSecours("motdepasse");
    expect(res.backupCodes).toHaveLength(5);
    expect(insert).toHaveBeenCalledOnce();
    expect(signInIsole).toHaveBeenCalledWith({ email: "agent@gsr.test", password: "motdepasse" });
    // La session de l'agent (AAL2) n'est jamais remplacée par une session AAL1.
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it("mot de passe incorrect : refus", async () => {
    clientSession({ a2FA: true, aal: "aal2" });
    clientAdmin();
    signInIsole.mockResolvedValueOnce({ error: { message: "Invalid login credentials" } });
    expect((await regenererMesCodesSecours("faux")).error).toBe("Mot de passe actuel incorrect.");
  });
});

describe("verifierCodeSecours — réinitialise la 2FA", () => {
  it("supprime l'ancien facteur, invalide les codes, impose la réactivation", async () => {
    clientSession({ a2FA: true, aal: "aal1" });
    const { admin, deleteEq } = clientAdmin();
    const res = await verifierCodeSecours("AAAA-1111");

    expect(res).toEqual({ success: true, reactivationRequise: true });
    expect(admin.auth.admin.mfa.deleteFactor).toHaveBeenCalledWith({ id: "facteur-1", userId: "user-1" });
    expect(deleteEq).toHaveBeenCalledWith("user_id", "user-1");
    expect(admin.auth.admin.updateUserById).toHaveBeenCalledWith("user-1", {
      app_metadata: { provider: "email", doit_reactiver_2fa: true },
    });
    expect(cookiesSet).toHaveBeenCalled();
  });

  it("code invalide : rien n'est supprimé", async () => {
    clientSession({ a2FA: true, aal: "aal1" });
    const { admin } = clientAdmin();
    expect((await verifierCodeSecours("ZZZZ-9999")).error).toMatch(/invalide/);
    expect(admin.auth.admin.mfa.deleteFactor).not.toHaveBeenCalled();
    expect(cookiesSet).not.toHaveBeenCalled();
  });
});

describe("prolongerSessionAdmin — ne pose plus le cookie sans session valide", () => {
  it("session refusée (ex. 2FA non validée) : pas de cookie", async () => {
    clientSession({ a2FA: true, aal: "aal1" });
    vi.mocked(getUserScope).mockRejectedValueOnce(new Error("Double authentification requise"));
    await prolongerSessionAdmin();
    expect(cookiesSet).not.toHaveBeenCalled();
  });

  it("session valide : cookie prolongé", async () => {
    clientSession({ a2FA: true, aal: "aal2" });
    vi.mocked(getUserScope).mockResolvedValueOnce({} as never);
    await prolongerSessionAdmin();
    expect(cookiesSet).toHaveBeenCalledOnce();
  });
});

describe("definirNouveauMotDePasse — page exemptée de 2FA, réservée au lien e-mail", () => {
  it("refuse une session ouverte avec le mot de passe seul", async () => {
    const auth = clientSession({ a2FA: true, aal: "aal1", amr: ["password"] });
    expect((await definirNouveauMotDePasse("nouveau-mdp")).error).toMatch(/expirée/);
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it("accepte une session ouverte par le lien de réinitialisation", async () => {
    const auth = clientSession({ a2FA: true, aal: "aal1", amr: ["recovery"] });
    expect(await definirNouveauMotDePasse("nouveau-mdp")).toEqual({});
    expect(auth.updateUser).toHaveBeenCalledWith({ password: "nouveau-mdp" });
  });
});

describe("/api/mobile-auth — désactivée", () => {
  it("répond 503 sans authentifier personne", async () => {
    const res = await mobileAuth();
    expect(res.status).toBe(503);
  });
});
