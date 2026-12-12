/**
 * Portail parents — preuve de possession du numéro du parent (audit sécurité
 * 2026-11-30, faille E2).
 *
 * Le matricule n'est pas un secret (imprimé sur les quittances) : il ne suffit
 * plus pour créer un compte parent ni pour accéder à un compte existant non
 * encore vérifié. Le parent doit aussi saisir le numéro de téléphone
 * enregistré par l'école à l'inscription : le contact parent 1, ou à défaut
 * le contact parent 2 (décision client). Pour l'aider, on affiche le début du
 * numéro (ex. « 01 97 •• •• •• ») — il reste 6 chiffres inconnus.
 */

/** Numéro de référence : contact parent 1, ou contact parent 2 s'il est vide. */
export function contactReference(contact1: string | null | undefined, contact2: string | null | undefined): string | null {
  const c1 = contact1?.trim();
  if (c1) return c1;
  const c2 = contact2?.trim();
  return c2 || null;
}

function chiffres(numero: string): string {
  let d = numero.replace(/\D/g, "");
  if (numero.trim().startsWith("00")) d = d.slice(2); // 00229… = +229…
  return d;
}

/**
 * Le numéro saisi correspond-il au numéro enregistré ? Espaces, tirets et
 * « + » ignorés ; pour un numéro béninois, l'indicatif +229 est facultatif.
 */
export function numerosCorrespondent(enregistre: string | null | undefined, saisi: string | null | undefined): boolean {
  if (!enregistre || !saisi) return false;
  const e = chiffres(enregistre);
  const s = chiffres(saisi);
  if (e.length < 8 || s.length < 8) return false;
  if (e === s) return true;
  return e.startsWith("229") && e.slice(3) === s;
}

/**
 * Indice affiché au parent : les 4 premiers chiffres du numéro (sans
 * indicatif béninois), le reste masqué, par paires. Ex. « 01 97 •• •• •• ».
 */
export function indiceTelephone(enregistre: string | null | undefined): string | null {
  if (!enregistre) return null;
  const d = chiffres(enregistre);
  if (d.length < 8) return null;
  const beninois = d.startsWith("229");
  const national = beninois ? d.slice(3) : d;
  const masque = national.slice(0, 4) + "•".repeat(national.length - 4);
  const paires = masque.match(/.{1,2}/g)!.join(" ");
  return beninois ? paires : `+${paires}`;
}
