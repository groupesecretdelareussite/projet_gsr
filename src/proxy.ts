import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_ACTIVITY_COOKIE } from "@/lib/admin-activity-cookie";
import { etat2FASession, doitReactiver2FA } from "@/lib/mfa-aal";

/**
 * Purge explicitement tous les fragments de cookies de session Supabase (sb-*-auth-token*)
 * ainsi que le cookie d'activité dans la réponse pour éviter qu'un état résiduel ou partiel
 * ne subsiste dans le navigateur.
 */
function purgerCookiesSession(res: NextResponse, req: NextRequest) {
  req.cookies.getAll().forEach((cookie) => {
    if (cookie.name.startsWith("sb-") || cookie.name === ADMIN_ACTIVITY_COOKIE) {
      res.cookies.set(cookie.name, "", {
        path: "/",
        maxAge: 0,
        expires: new Date(0),
      });
    }
  });
}

export async function proxy(request: NextRequest) {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-pathname", request.nextUrl.pathname);

  let response = NextResponse.next({ request: { headers: requestHeaders } });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request: { headers: requestHeaders } });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // §Supabase SSR : toujours utiliser getUser() dans le middleware / proxy pour
  // valider le token auprès du serveur Auth et rafraîchir automatiquement les jetons expirés.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const aActiviteValide = Boolean(request.cookies.get(ADMIN_ACTIVITY_COOKIE));
  const isLoginPage = request.nextUrl.pathname === "/admin/login";
  const isVerifier2faPage = request.nextUrl.pathname === "/admin/verifier-2fa";
  const isAdminRoute = request.nextUrl.pathname.startsWith("/admin");

  // Routes accessibles sans session Supabase Auth : connexion + flux "mot de
  // passe oublié" (demande + lien de confirmation qui pose la session lui-même).
  const isRoutePubliqueAdmin =
    isLoginPage ||
    request.nextUrl.pathname === "/admin/mot-de-passe-oublie" ||
    request.nextUrl.pathname.startsWith("/admin/auth/confirm");

  // Audit sécurité 2026-11-30 (E1) — la 2FA se vérifie sur le niveau AAL de
  // la session (jeton signé par Supabase + facteurs lus via getUser()), plus
  // jamais sur la seule présence du cookie d'activité (falsifiable).
  const pathname = request.nextUrl.pathname;
  const isRouteStaff = isAdminRoute || pathname.startsWith("/td/coord");
  const etat2FA = user && isRouteStaff ? await etat2FASession(supabase, user) : null;
  const verification2FARequise = etat2FA?.verificationRequise === true;

  if (!user && isAdminRoute && !isRoutePubliqueAdmin) {
    const redirectResponse = NextResponse.redirect(new URL("/admin/login", request.url));
    purgerCookiesSession(redirectResponse, request);
    return redirectResponse;
  }

  if (user && (isLoginPage || isVerifier2faPage)) {
    // Jamais vers le tableau de bord tant que la 2FA n'est pas validée (sinon
    // boucle tableau-de-bord <-> verifier-2fa avec un cookie d'activité présent).
    if (aActiviteValide && !verification2FARequise) {
      return NextResponse.redirect(new URL("/admin/tableau-de-bord", request.url));
    }
    // Si sur /admin/verifier-2fa avec un utilisateur connecté mais sans cookie d'activité :
    // C'est l'état attendu pendant le challenge 2FA. Laisser afficher l'écran sans purger.
    if (isVerifier2faPage) {
      return response;
    }
    // Session Supabase résiduelle sur login mais cookie d'activité absent (inactivité 20 min ou déconnexion) :
    // Ne JAMAIS rediriger vers /admin/tableau-de-bord pour éviter la boucle infinie (ERR_TOO_MANY_REDIRECTS).
    // Purger les cookies obsolètes et laisser afficher l'écran de connexion.
    purgerCookiesSession(response, request);
    return response;
  }

  // Compte avec 2FA active resté en AAL1 (mot de passe seul) : renvoyé vers
  // l'écran 2FA, quel que soit le cookie qu'il présente. Exemptions : écrans
  // publics, l'écran 2FA lui-même, et la réinitialisation de mot de passe
  // (session ouverte par lien e-mail ; definirNouveauMotDePasse refuse toute
  // session qui n'en provient pas).
  const isRouteExempteeMfa =
    isRoutePubliqueAdmin || isVerifier2faPage || pathname === "/admin/reinitialiser-mot-de-passe";

  if (user && isRouteStaff && !isRouteExempteeMfa && verification2FARequise) {
    return NextResponse.redirect(new URL("/admin/verifier-2fa", request.url));
  }

  // Portail TD (§5.3) — le coordonnateur réutilise la même session Supabase
  // Auth que /admin. Les professeurs n'ont pas de session Supabase Auth du
  // tout (auth custom bcrypt+cookie, § lib/session-td.ts) : leurs routes
  // /td/prof/* ne sont donc jamais gardées ici, elles se protègent elles-mêmes
  // côté Server Component, comme le portail parents.
  const isTdLoginPage = request.nextUrl.pathname === "/td/login";
  const isTdCoordRoute = request.nextUrl.pathname.startsWith("/td/coord");

  if (!user && isTdCoordRoute) {
    const redirectResponse = NextResponse.redirect(new URL("/td/login", request.url));
    purgerCookiesSession(redirectResponse, request);
    return redirectResponse;
  }

  if (user && isTdLoginPage) {
    if (aActiviteValide) {
      return NextResponse.redirect(new URL("/td/coord/dashboard", request.url));
    }
    purgerCookiesSession(response, request);
    return response;
  }

  // Backstop serveur du timeout d'inactivité (20 min, §5.6). Le watcher JS
  // (AdminInactivityWatcher) rafraîchit ADMIN_ACTIVITY_COOKIE tant qu'il y a
  // une vraie interaction utilisateur ; s'il a expiré alors que la session
  // Supabase est toujours valide (onglet en arrière-plan que le navigateur a
  // throttled/gelé, JS désactivé, etc.), on force la déconnexion ici plutôt
  // que de compter uniquement sur le JS. Partagé /admin + /td/coord car les
  // deux réutilisent la même session. Exempte /admin/reinitialiser-mot-de-passe :
  // sa session est posée par le flux "mot de passe oublié" (code exchange),
  // jamais par login(), donc ce cookie n'y est jamais présent — l'exempter
  // évite de casser ce flux, sans rouvrir l'accès sans session (déjà garanti
  // par la vérification !user && isAdminRoute ci-dessus).
  const isRouteExempteeInactivite =
    isRoutePubliqueAdmin ||
    isVerifier2faPage ||
    request.nextUrl.pathname === "/admin/reinitialiser-mot-de-passe";
  const routeProtegeeParInactivite = (isAdminRoute && !isRouteExempteeInactivite) || isTdCoordRoute;

  if (user && routeProtegeeParInactivite && !aActiviteValide) {
    const destination = isTdCoordRoute ? "/td/login" : "/admin/login";
    const redirectResponse = NextResponse.redirect(new URL(destination, request.url));
    purgerCookiesSession(redirectResponse, request);
    return redirectResponse;
  }

  // Après une connexion par code de secours, la 2FA (ancien téléphone) a été
  // supprimée : l'agent doit la réactiver avant d'accéder au reste.
  if (user && routeProtegeeParInactivite && pathname !== "/admin/mon-compte" && doitReactiver2FA(user)) {
    return NextResponse.redirect(new URL("/admin/mon-compte?reactiver2fa=1", request.url));
  }

  return response;
}

export const config = {
  matcher: ["/admin/:path*", "/td/:path*"],
};
