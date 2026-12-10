import { LEGAL_PATHS } from "@/lib/legal";
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PUBLIC = [...LEGAL_PATHS, "/.well-known", "/pricing", "/login", "/auth", "/d/", "/api/inngest", "/api/webhooks", "/_next", "/favicon"];

/** Pages that belong on the public website rather than in the app. */
const SITE_PATHS = ["/pricing", ...LEGAL_PATHS, "/robots.txt", "/sitemap.xml", "/brand/", "/icon", "/apple-icon"];
const isSitePath = (p: string) => p === "/" || SITE_PATHS.some((x) => p.startsWith(x));

/**
 * Addresses. Two modes, both off until their variables are set:
 * - Split (MARKETING_HOST=deark.ai, APP_HOST=app.deark.ai): the website lives on deark.ai and
 *   everything else (sign-in, the app, client links, API) on app.deark.ai.
 * - Single (CANONICAL_HOST=deark.ai): one address for everything.
 * In both, www and the old *.up.railway.app address redirect, keeping the path.
 */
function routeHost(request: NextRequest) {
  const host = (request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "").split(":")[0].toLowerCase();
  if (!host) return null;
  const { pathname, search } = request.nextUrl;
  const go = (to: string, path = pathname) => NextResponse.redirect(new URL(path + search, `https://${to}`), 308);
  const site = process.env.MARKETING_HOST, app = process.env.APP_HOST;

  if (site && app) {
    if (host === `www.${site}`) return go(site);
    if (host.endsWith(".up.railway.app")) return go(isSitePath(pathname) && pathname !== "/" ? site : app, pathname === "/" ? "/dashboard" : pathname);
    if (host === site && !isSitePath(pathname)) return go(app);
    if (host === app && pathname === "/") return go(app, "/dashboard");
    if (host === app && (pathname.startsWith("/pricing") || LEGAL_PATHS.includes(pathname))) return go(site);
    return null;
  }
  const canonical = process.env.CANONICAL_HOST;
  if (canonical && host !== canonical && (host === `www.${canonical}` || host.endsWith(".up.railway.app"))) return go(canonical);
  return null;
}

export async function proxy(request: NextRequest) {
  const routed = routeHost(request);
  if (routed) return routed;

  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => {
          for (const c of list) request.cookies.set(c.name, c.value);
          response = NextResponse.next({ request });
          for (const c of list) response.cookies.set(c.name, c.value, c.options);
        },
      },
    },
  );
  const { data } = await supabase.auth.getClaims();
  const path = request.nextUrl.pathname;
  const isPublic = path === "/" || PUBLIC.some((p) => path.startsWith(p));
  if (!data?.claims && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", path);
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|svg|woff2?)$).*)"],
};
