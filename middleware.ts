import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { LINK_COOKIE, SESSION_CHECK_SECONDS, SSO_COOKIE, hostCookie, hubCall, readLink, signLink, ssoEnabled } from "@/lib/flame-core";

const SESSION_PATHS = /^\/(account|admin|branch|login|register|checkout|orders|messages|api\/leads|api\/me|api\/messages)(\/|$)/;
const LIVE_HOSTS = new Set(["www.managerspizza.com", "managerspizza.com"]);
const BOT = /bot|crawl|spider|slurp|facebookexternalhit|preview|lighthouse/i;

/**
 * One FLAME PH account: a visitor who isn't signed in here is checked once with flameph.org, which signs them in
 * here if they're signed in there (see lib/flame-core.ts). The check goes through /auth/flame/start, which keeps a
 * one-time check in this browser. The flame_sso cookie stops repeat checks for a few hours and stays "off" after they
 * log out. Pages that need the signed-in user also get their session cookie refreshed.
 *
 * Logout everywhere: a member who signed in with FLAME PH is re-checked with flameph.org at most once a minute. Logged
 * out on another FLAME PH site, account closed or suspended, or the shared sign-in switched off: the session here ends.
 * If flameph.org can't be reached, the check is simply tried again on the next page.
 */
export async function middleware(request: NextRequest) {
  const signedIn = request.cookies.getAll().some((c) => c.name.startsWith("sb-") && c.name.includes("auth-token"));
  if (!signedIn && wantsSsoCheck(request)) {
    const next = request.nextUrl.pathname + request.nextUrl.search;
    const res = NextResponse.redirect(new URL(`/auth/flame/start?silent=1&next=${encodeURIComponent(next)}`, request.url));
    res.cookies.set(SSO_COOKIE, "checked", { maxAge: 60 * 60 * 6, path: "/", sameSite: "lax", secure: true, httpOnly: true });
    return res;
  }

  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const linkValue = request.cookies.get(LINK_COOKIE)?.value;
  const now = Math.floor(Date.now() / 1000);
  const link = signedIn && linkValue ? readLink(linkValue) : null;
  const checkDue = signedIn && !!linkValue && request.method === "GET" && !request.nextUrl.pathname.startsWith("/auth/") && (!link || now - link.chk > SESSION_CHECK_SECONDS);
  if (!url || !key || (!SESSION_PATHS.test(request.nextUrl.pathname) && !checkDue)) return response;

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  const user = (await supabase.auth.getUser()).data.user;

  if (checkDue && user) {
    if (!link || link.uid !== user.id) {
      response.cookies.set(LINK_COOKIE, "", { ...hostCookie, maxAge: 0 });
    } else {
      const status = await hubCall<{ active?: boolean }>("/api/sso/status", "sso-status", { sub: link.sub, since: link.since }, 4000);
      if (status && status.active === false) {
        await supabase.auth.signOut({ scope: "local" });
        const res = NextResponse.redirect(request.nextUrl);
        for (const c of response.cookies.getAll()) res.cookies.set(c);
        res.cookies.set(LINK_COOKIE, "", { ...hostCookie, maxAge: 0 });
        res.cookies.set(SSO_COOKIE, "off", { ...hostCookie, maxAge: 60 * 60 * 24 * 30 });
        return res;
      }
      if (status?.active) {
        const fresh = signLink({ ...link, chk: now });
        if (fresh) response.cookies.set(LINK_COOKIE, fresh, { ...hostCookie, maxAge: 60 * 60 * 24 * 30 });
      }
    }
  }
  return response;
}

function wantsSsoCheck(request: NextRequest) {
  return (
    ssoEnabled() &&
    request.method === "GET" &&
    LIVE_HOSTS.has(request.nextUrl.hostname) &&
    !request.cookies.has("flame_sso") &&
    !request.nextUrl.pathname.startsWith("/auth/") &&
    !request.nextUrl.pathname.startsWith("/api/") &&
    (request.headers.get("accept") ?? "").includes("text/html") &&
    !request.headers.has("next-router-prefetch") &&
    !request.headers.has("rsc") &&
    !BOT.test(request.headers.get("user-agent") ?? "")
  );
}

export const config = {
  // Node.js (not Edge): the sign-in checks use node:crypto, like the rest of lib/flame-core.ts.
  runtime: "nodejs",
  // Every page and the API routes that need the session; not Next.js assets, images or files.
  matcher: ["/((?!_next/|favicon|icon|apple-touch|og\\.png|brand/|sw\\.js|manifest|robots\\.txt|sitemap\\.xml|.*\\.(?:png|jpg|jpeg|svg|webp|ico|js|css|txt|xml|json|woff2?)$).*)"],
};
