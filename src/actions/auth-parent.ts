"use server";

import bcrypt from "bcryptjs";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { getUserScope } from "@/lib/auth-scope";
import { getParentSession } from "@/lib/session-parent";
import { tropDeTentatives, enregistrerTentative, extraireIpClient } from "@/lib/brute-force";
import { contactReference, numerosCorrespondent, indiceTelephone } from "@/lib/parent-telephone";
import { messageErreurPublic } from "@/lib/erreurs";

const ERREUR_TROP_DE_TENTATIVES = "Trop de tentatives, réessayez dans 15 minutes.";
const ERREUR_TELEPHONE = "Ce numéro ne correspond pas à celui enregistré par l'école pour cet élève.";
const ERREUR_SANS_TELEPHONE =
  "Aucun numéro de parent n'est enregistré pour cet élève. Contactez l'école pour le faire ajouter.";

/** Les demandes d'indice sont comptées à part : elles ne consomment pas les essais de connexion du parent, mais restent plafonnées par adresse IP (anti-collecte en masse). */
const identifiantIndice = (matricule: string) => `indice:${matricule}`;

/**
 * §9 Écran A. Service role obligatoire : les parents n'ont pas de session
 * Supabase Auth, donc pas de RLS possible tant qu'ils ne sont pas connectés
 * via ce mécanisme séparé (iron-session).
 */
export async function connexionParent(matricule: string, motDePasse: string): Promise<{ error?: string }> {
  const supabaseAdmin = createServiceRoleClient();
  const ip = await extraireIpClient();

  if (await tropDeTentatives(supabaseAdmin, matricule, "parent", ip)) {
    return { error: "Trop de tentatives, réessayez dans 15 minutes." };
  }

  const { data: compte } = await supabaseAdmin
    .from("comptes_parents")
    .select("mot_de_passe, telephone_verifie")
    .eq("matricule", matricule)
    .maybeSingle();

  if (!compte) {
    await enregistrerTentative(supabaseAdmin, matricule, "parent", false, ip);
    return { error: "Identifiants invalides" };
  }

  const valide = await bcrypt.compare(motDePasse, compte.mot_de_passe);
  await enregistrerTentative(supabaseAdmin, matricule, "parent", valide, ip);

  if (!valide) {
    return { error: "Identifiants invalides" };
  }

  await supabaseAdmin
    .from("comptes_parents")
    .update({ derniere_connexion: new Date().toISOString() })
    .eq("matricule", matricule);

  const session = await getParentSession();
  session.matricule = matricule;
  // Compte non vérifié (créé avant la correction E2) : le tableau de bord
  // renverra vers la vérification unique du numéro.
  session.telephoneVerifie = compte.telephone_verifie === true;
  await session.save();

  return {};
}

export interface CreerCompteParentInput {
  matricule: string;
  telephone: string;
  motDePasse: string;
}

const ERREUR_CREATION_GENERIQUE = "Matricule introuvable ou un compte existe déjà";

function normaliserMatricule(matricule: string): string {
  return (matricule ?? "").trim().toUpperCase();
}

/**
 * Création de compte, étape 1 — après saisie du matricule, renvoie l'indice
 * du numéro enregistré par l'école (ex. « 01 97 •• •• •• ») pour aider le
 * parent à saisir le bon. Audit sécurité 2026-11-30 (E2) : chaque demande est
 * comptée dans la protection anti-brute-force (identifiant `indice:…`,
 * plafond par IP) pour empêcher la collecte en masse d'indices.
 */
export async function obtenirIndiceCreationCompte(matriculeSaisi: string): Promise<{ error?: string; indice?: string }> {
  const matricule = normaliserMatricule(matriculeSaisi);
  if (!matricule) return { error: ERREUR_CREATION_GENERIQUE };

  const supabaseAdmin = createServiceRoleClient();
  const ip = await extraireIpClient();

  if (await tropDeTentatives(supabaseAdmin, identifiantIndice(matricule), "parent", ip)) {
    return { error: ERREUR_TROP_DE_TENTATIVES };
  }
  await enregistrerTentative(supabaseAdmin, identifiantIndice(matricule), "parent", false, ip);

  const { data: eleve } = await supabaseAdmin
    .from("eleves")
    .select("contact_parent, contact_parent_2")
    .eq("matricule", matricule)
    .maybeSingle();
  if (!eleve) return { error: ERREUR_CREATION_GENERIQUE };

  const { data: compteExistant } = await supabaseAdmin
    .from("comptes_parents")
    .select("id")
    .eq("matricule", matricule)
    .maybeSingle();
  if (compteExistant) return { error: ERREUR_CREATION_GENERIQUE };

  const indice = indiceTelephone(contactReference(eleve.contact_parent, eleve.contact_parent_2));
  if (!indice) return { error: ERREUR_SANS_TELEPHONE };
  return { indice };
}

/**
 * §9 Écran B — le matricule doit déjà exister dans `eleves` (quel que soit son
 * statut, §12.10). Rate-limité comme connexionParent (même table
 * `login_attempts`, portail "parent") : sans ça, le format de matricule
 * documenté et court ([INITIALE][MM][AA][XXXX]) est brute-forçable, et sans
 * message générique un attaquant pouvait distinguer "introuvable" de "compte
 * déjà existant" pour énumérer les élèves inscrits (audit sécurité 2026-08-10).
 *
 * Audit sécurité 2026-11-30 (E2) : le matricule seul ne suffit plus — le
 * parent doit saisir le numéro enregistré par l'école (contact parent 1, à
 * défaut contact parent 2). Un mauvais numéro compte comme un échec : avec 6
 * chiffres inconnus et 8 échecs max / 15 min par matricule, le deviner est
 * hors de portée.
 */
export async function creerCompteParent(input: CreerCompteParentInput): Promise<{ error?: string }> {
  if (input.motDePasse.length < 8) {
    return { error: "Le mot de passe doit contenir au moins 8 caractères" };
  }
  const matricule = normaliserMatricule(input.matricule);

  const supabaseAdmin = createServiceRoleClient();
  const ip = await extraireIpClient();

  if (await tropDeTentatives(supabaseAdmin, matricule, "parent", ip)) {
    return { error: ERREUR_TROP_DE_TENTATIVES };
  }

  const { data: eleve } = await supabaseAdmin
    .from("eleves")
    .select("id, contact_parent, contact_parent_2")
    .eq("matricule", matricule)
    .maybeSingle();
  if (!eleve) {
    await enregistrerTentative(supabaseAdmin, matricule, "parent", false, ip);
    return { error: ERREUR_CREATION_GENERIQUE };
  }

  const { data: compteExistant } = await supabaseAdmin
    .from("comptes_parents")
    .select("id")
    .eq("matricule", matricule)
    .maybeSingle();
  if (compteExistant) {
    await enregistrerTentative(supabaseAdmin, matricule, "parent", false, ip);
    return { error: ERREUR_CREATION_GENERIQUE };
  }

  const reference = contactReference(eleve.contact_parent, eleve.contact_parent_2);
  if (!reference) return { error: ERREUR_SANS_TELEPHONE };
  if (!numerosCorrespondent(reference, input.telephone)) {
    await enregistrerTentative(supabaseAdmin, matricule, "parent", false, ip);
    return { error: ERREUR_TELEPHONE };
  }

  const hash = await bcrypt.hash(input.motDePasse, 10);
  const { error } = await supabaseAdmin
    .from("comptes_parents")
    .insert({ matricule, mot_de_passe: hash, telephone_verifie: true });
  if (error) return { error: messageErreurPublic(error, "auth-parent.creerCompteParent") };

  await enregistrerTentative(supabaseAdmin, matricule, "parent", true, ip);

  const session = await getParentSession();
  session.matricule = matricule;
  session.telephoneVerifie = true;
  await session.save();

  return {};
}

/**
 * Vérification unique d'un compte existant (audit sécurité 2026-11-30, E2) :
 * les comptes créés avant la correction l'ont été avec le seul matricule, on
 * ne peut donc pas savoir s'ils appartiennent au vrai parent. Après la
 * connexion, le parent confirme une fois le numéro enregistré par l'école ;
 * le tableau de bord reste inaccessible tant que ce n'est pas fait.
 */
export async function verifierTelephoneParent(telephone: string): Promise<{ error?: string }> {
  const session = await getParentSession();
  if (!session.matricule) return { error: "Session expirée, reconnectez-vous." };
  const matricule = session.matricule;

  const supabaseAdmin = createServiceRoleClient();
  const ip = await extraireIpClient();

  if (await tropDeTentatives(supabaseAdmin, matricule, "parent", ip)) {
    return { error: ERREUR_TROP_DE_TENTATIVES };
  }

  const { data: eleve } = await supabaseAdmin
    .from("eleves")
    .select("contact_parent, contact_parent_2")
    .eq("matricule", matricule)
    .maybeSingle();
  const reference = contactReference(eleve?.contact_parent, eleve?.contact_parent_2);
  if (!reference) return { error: ERREUR_SANS_TELEPHONE };

  if (!numerosCorrespondent(reference, telephone)) {
    await enregistrerTentative(supabaseAdmin, matricule, "parent", false, ip);
    return { error: ERREUR_TELEPHONE };
  }

  const { error } = await supabaseAdmin
    .from("comptes_parents")
    .update({ telephone_verifie: true })
    .eq("matricule", matricule);
  if (error) return { error: messageErreurPublic(error, "auth-parent.verifierTelephoneParent") };

  session.telephoneVerifie = true;
  await session.save();
  return {};
}

export async function deconnexionParent() {
  const session = await getParentSession();
  session.destroy();
}

/**
 * §5.7 GSR_ARCHITECTURE.md — les parents n'ont pas de flux natif « mot de
 * passe oublié » (pas de Supabase Auth). Réinitialisation manuelle,
 * réservée au coordonnateur.
 */
export async function reinitialiserMotDePasseParent(matricule: string, nouveauMdp: string): Promise<{ error?: string }> {
  const scope = await getUserScope(await createClient());
  if (scope.role !== "coordonnateur") throw new Error("Non autorisé");

  if (nouveauMdp.length < 8) {
    return { error: "Le mot de passe doit contenir au moins 8 caractères" };
  }

  const supabaseAdmin = createServiceRoleClient();

  const { data: compte } = await supabaseAdmin
    .from("comptes_parents")
    .select("id")
    .eq("matricule", matricule)
    .maybeSingle();
  if (!compte) return { error: "Aucun compte parent pour ce matricule" };

  const hash = await bcrypt.hash(nouveauMdp, 10);
  const { error } = await supabaseAdmin.from("comptes_parents").update({ mot_de_passe: hash }).eq("matricule", matricule);
  if (error) return { error: messageErreurPublic(error, "auth-parent.reinitialiserMotDePasseParent") };

  return {};
}

/**
 * §5.6 GSR_ARCHITECTURE.md — fenêtre glissante de 20 min : le cookie
 * iron-session a un `maxAge` fixe calculé depuis la connexion, donc sans
 * appel périodique il expirerait même si le parent reste actif. Appelée par
 * ParentInactivityWatcher tant qu'il y a de l'activité.
 */
export async function prolongerSessionParent(): Promise<{ error?: string }> {
  const session = await getParentSession();
  if (!session.matricule) return { error: "Session expirée" };
  await session.save();
  return {};
}
