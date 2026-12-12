import { getIronSession, type IronSession, type SessionOptions } from "iron-session";
import { cookies } from "next/headers";

export interface ParentSessionData {
  matricule?: string;
  /**
   * Le parent a prouvé connaître le numéro enregistré par l'école (audit
   * sécurité 2026-11-30, E2). Absent/false : le tableau de bord renvoie vers
   * /portail-parents/verifier-telephone (cas des comptes créés avant la
   * correction, et des sessions ouvertes avant son déploiement).
   */
  telephoneVerifie?: boolean;
}

/**
 * §9/§5.2 GSR_ARCHITECTURE.md — session cookie signée, distincte de Supabase
 * Auth (les parents n'ont pas de compte Supabase Auth).
 */
const sessionOptions: SessionOptions = {
  password: process.env.PARENT_SESSION_SECRET!,
  cookieName: "gsr_parent_session",
  cookieOptions: {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 1200, // 20 min — fenêtre glissante : prolongée par prolongerSessionParent() tant qu'il y a de l'activité (cf. ParentInactivityWatcher)
  },
};

export async function getParentSession(): Promise<IronSession<ParentSessionData>> {
  return getIronSession<ParentSessionData>(await cookies(), sessionOptions);
}
