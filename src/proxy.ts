import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

/** Everything in `src/app/(public)`. */
const PUBLIC_PAGES = ["/about", "/privacy", "/terms"];

// Only looks for a cookie, so it needs no database. The layouts check whether
// the login is valid. Signed-in users aren't redirected away from login here,
// because an expired cookie would loop.
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isPublicRoute =
    pathname.startsWith("/auth") || pathname.startsWith("/api/") || PUBLIC_PAGES.includes(pathname);

  if (!isPublicRoute && !getSessionCookie(request)) {
    return NextResponse.redirect(new URL("/auth/login", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization)
     * - favicon.ico, sitemap.xml, robots.txt
     * - public folder assets (icons, manifest, etc.)
     */
    "/((?!_next/static|_next/image|favicon.ico|icons/|sw.js|offline.html|manifest.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
