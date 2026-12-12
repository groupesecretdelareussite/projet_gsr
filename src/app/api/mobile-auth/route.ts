import { NextResponse } from "next/server";

/**
 * Authentification de l'application mobile — DÉSACTIVÉE (audit sécurité
 * 2026-11-30, faille E1).
 *
 * Cette route faisait partie de l'application web déployée en production
 * alors que l'application mobile (`gsr-mobile/`) n'est pas déployée. Elle
 * renvoyait une session staff complète sur le seul mot de passe, sans jamais
 * demander la double authentification : n'importe qui pouvait l'appeler pour
 * contourner la 2FA.
 *
 * À reconstruire au moment du déploiement de l'application mobile, avec la
 * 2FA (session AAL2 exigée pour tout compte dont la 2FA est active) et un
 * véritable jeton de session pour les professeurs TD. L'ancienne
 * implémentation reste consultable dans l'historique git (avant ce commit).
 */
export async function POST() {
  return NextResponse.json(
    { error: "La connexion depuis l'application mobile n'est pas encore disponible." },
    { status: 503 }
  );
}
