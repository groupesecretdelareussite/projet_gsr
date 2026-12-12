/**
 * Lecture intégrale d'une requête Supabase par tranches successives.
 *
 * PostgREST plafonne silencieusement le nombre de lignes renvoyées par requête
 * (`max-rows` : 1 000 sur l'instance de test, 2 000 en production). Pour tout
 * calcul financier qui additionne des lignes (caisses, rémunérations…), une
 * requête simple tronquerait le résultat sans aucune erreur dès que le volume
 * dépasse ce plafond. Ce helper enchaîne les `.range()` jusqu'à épuisement.
 *
 * `construire(from, to)` doit renvoyer la requête complète (filtres + `.order()`
 * sur une colonne unique, ex. `id`, pour une pagination stable) terminée par
 * `.range(from, to)`.
 *
 * La taille de lot (1 000) reste ≤ au plus petit `max-rows` connu : un lot
 * renvoyé incomplet signifie donc bien « plus rien à lire ».
 */
export const TAILLE_LOT_LECTURE = 1000;

export async function lireParLots<T>(
  construire: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string; code?: string } | null }>,
  tailleLot: number = TAILLE_LOT_LECTURE
): Promise<T[]> {
  const resultat: T[] = [];
  for (let from = 0; ; from += tailleLot) {
    const { data, error } = await construire(from, from + tailleLot - 1);
    // Code PostgreSQL conservé : messageErreurPublic (src/lib/erreurs.ts) doit
    // pouvoir distinguer une erreur base de données d'une erreur applicative.
    if (error) throw Object.assign(new Error(error.message), { code: error.code ?? "" });
    const lot = data ?? [];
    resultat.push(...lot);
    if (lot.length < tailleLot) return resultat;
  }
}
