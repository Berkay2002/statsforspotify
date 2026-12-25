import { type NextRequest, NextResponse } from "next/server";
import { isFriendPage } from "@/lib/auth/next-path";
import { updateSession } from "@/lib/supabase/middleware";
import { rankingStorageMaintenance, blocksMaintenanceRequest } from "@/lib/maintenance";

export async function proxy(request: NextRequest) {
  if (rankingStorageMaintenance && blocksMaintenanceRequest(request.nextUrl.pathname, request.method)) {
    return NextResponse.json(
      { error: "Brief maintenance in progress. Please try again shortly." },
      { status: 503, headers: {
        "Cache-Control": "private, no-store",
        "Retry-After": "300",
        "X-Ranking-Storage-Maintenance": process.env.VERCEL_GIT_COMMIT_SHA ?? "local",
      } },
    );
  }
  // Next.js answers an address like /%E0%A4%A with a bare error page. It is an address that doesn't exist, like any other.
  try { decodeURIComponent(request.nextUrl.pathname); } catch { return NextResponse.rewrite(new URL("/not-found", request.url)); }
  const { user, supabaseResponse } = await updateSession(request);

  if (request.nextUrl.pathname === "/api/snapshot") {
    supabaseResponse.headers.set("X-Ranking-Storage-Release", process.env.VERCEL_GIT_COMMIT_SHA ?? "local");
  }

  // Protected routes - redirect to home if not authenticated
  if (request.nextUrl.pathname.startsWith("/dashboard") || request.nextUrl.pathname.startsWith("/profile")) {
    if (!user) {
      const url = request.nextUrl.clone();
      url.pathname = "/";
      const start = NextResponse.redirect(url);
      // Somebody with the link to a friend's page comes back to it after signing in (app/(public)/auth/callback)
      const { pathname, search } = request.nextUrl, asked = [pathname + search, pathname].find(isFriendPage);
      if (asked) start.cookies.set("after-sign-in", asked, { httpOnly: true, sameSite: "lax", secure: url.protocol === "https:", path: "/auth/callback", maxAge: 1800 });
      return start;
    }
  }

  // If user is authenticated and on home page, redirect to dashboard. With an error in the address, somebody who is
  // signed in must be able to read it, for example to connect Spotify again.
  if (request.nextUrl.pathname === "/" && user && !request.nextUrl.searchParams.has("error")) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - sw.js (the page for when there is no connection)
     * - public folder
     */
    "/((?!_next/static|_next/image|favicon.ico|sw.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
