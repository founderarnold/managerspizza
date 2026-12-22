import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE, LINK_COOKIE, SSO_COOKIE, checkState, hostCookie, hubCall, nonceMatches, signInByEmail, signLink, sitePath } from "@/lib/flame-sso";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase-server";

type Who = { sub: string; email: string; name: string | null; nonce: string; iat: number };

/**
 * flameph.org sends visitors back here with a one-time ticket and the `state` this browser started with, or with
 * error=login_required / sso_off / not_active. The ticket is swapped server-to-server at the hub; the nonce the hub
 * hands back must match the one in this browser's cookie. A ticket from another browser (a forwarded link) is refused.
 */
export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const origin = request.nextUrl.origin;
  let next = sitePath(sp.get("next"), origin);

  const bound = checkState(request.cookies.get(AUTH_COOKIE)?.value, sp.get("state"));
  const code = sp.get("code");
  let signedIn = false;
  let link: string | null = null;
  if (bound && code) {
    const who = await hubCall<Who>("/api/sso/token", "sso-token", { code });
    const supabase = await supabaseServer();
    const admin = supabaseAdmin();
    if (who?.email && who.sub && nonceMatches(bound.nonce, who.nonce) && supabase && admin) {
      let current = (await supabase.auth.getUser()).data.user;
      if (current?.email?.toLowerCase() !== who.email) {
        const { ok } = await signInByEmail(admin, supabase, who.email, who.name ?? undefined);
        if (ok) current = (await supabase.auth.getUser()).data.user;
        else console.error("auth/flame: could not sign in");
      }
      if (current?.email?.toLowerCase() === who.email) {
        signedIn = true;
        const now = Math.floor(Date.now() / 1000);
        link = signLink({ sub: who.sub, uid: current.id, since: now, chk: now });
        // Keep the FLAME PH code on the account, so chats can be listed in the member's FLAME PH Messages (one inbox).
        if (current.app_metadata?.flame_sub !== who.sub) await admin.auth.admin.updateUserById(current.id, { app_metadata: { ...current.app_metadata, flame_sub: who.sub } });
        // First visit with a FLAME PH account: ask for the business details Manager's Pizza needs.
        const { data: profile } = await admin.from("profiles").select("id").eq("id", current.id).maybeSingle();
        if (!profile) next = `/account/complete?next=${encodeURIComponent(next)}`;
      }
    } else {
      console.error("auth/flame: ticket refused");
    }
  } else if (code) {
    console.error("auth/flame: browser check failed");
  }
  const res = NextResponse.redirect(`${origin}${next}`, { headers: { "Referrer-Policy": "no-referrer", "Cache-Control": "no-store" } });
  res.cookies.set(AUTH_COOKIE, "", { ...hostCookie, maxAge: 0 });
  if (link) res.cookies.set(LINK_COOKIE, link, { ...hostCookie, maxAge: 60 * 60 * 24 * 30 });
  if (!signedIn) res.cookies.set(SSO_COOKIE, "checked", { ...hostCookie, maxAge: 60 * 60 * 6 });
  return res;
}
