import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * One FLAME PH account across the ecosystem (flameph.org, NegosyoDepot, MarketplacePH, Manager's Pizza), with
 * flameph.org as the hub. Visitors signed in on flameph.org are signed in here automatically, and signing in here
 * signs them in on flameph.org too. Accounts are matched by verified email.
 *
 * Since Dec 2026 (same method as MarketplacePH and NegosyoDepot, "Phase 10A"): the address only ever carries a
 * one-time ticket that is tied to the visitor's own browser. Who the visitor is goes server-to-server, signed with
 * this site's key: SSO_SECRET_MANAGERSPIZZA (the hub's name for it), or SSO_SECRET as before. Everything is off until
 * a key is set.
 *
 * This file has no "server-only" marker so middleware.ts can use it too; it must still never be imported by a
 * browser component (lib/flame-sso.ts is the server-only entry for pages and routes).
 */

export const SSO_CLIENT = "managerspizza";
export const SSO_HUB = "flameph";
export const HUB_URL = "https://www.flameph.org";
export const SITE_URL = "https://www.managerspizza.com";
/** "checked" for a while after asking the hub (no repeat checks), "off" after logging out. */
export const SSO_COOKIE = "flame_sso";

const strong = (s: string | undefined) => (s && s.length >= 32 ? s : null);
const secret = () => strong(process.env.SSO_SECRET_MANAGERSPIZZA) ?? strong(process.env.SSO_SECRET);
export const ssoEnabled = () => secret() !== null;

const mac = (key: string, data: string) => createHmac("sha256", key).update(data).digest();
const b64 = (v: string | Buffer) => Buffer.from(v).toString("base64url");
export const randomToken = (bytes = 24) => randomBytes(bytes).toString("base64url");
export const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");
export const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/**
 * The browser keeps a random `state` and `nonce` here while it visits flameph.org. The hub sends back only a one-time
 * ticket plus `state`; this server swaps the ticket at the hub, which hands back `nonce`. Both must match this cookie,
 * so a ticket that started in someone else's browser (a forwarded link) never signs anyone in.
 * Host-only (__Host-, no Domain), so no other site or subdomain can read or plant it.
 */
export const AUTH_COOKIE = "__Host-flame_auth";
/** Who flameph.org says this member is, and when this session started: re-checked with the hub every minute. */
export const LINK_COOKIE = "__Host-flame_link";
/** Proof for signing in on flameph.org after signing in here (see /auth/flame/push). */
export const PUSH_COOKIE = "__Host-flame_push";
export const hostCookie = { path: "/", sameSite: "lax" as const, secure: true, httpOnly: true };
export const SESSION_CHECK_SECONDS = 60;

/** A signed message to the hub: this site's key, a purpose, a single-use id, 2 minutes to live. Never a sign-in token. */
export function signSiteCall(purpose: string, claims: Record<string, unknown>, ttlSeconds = 120): string | null {
  const key = secret();
  if (!key) return null;
  const now = Math.floor(Date.now() / 1000);
  const body = b64(JSON.stringify({ ...claims, iss: SSO_CLIENT, aud: SSO_HUB, typ: purpose, jti: randomToken(18), iat: now, exp: now + ttlSeconds }));
  return `v1.${body}.${b64(mac(key, `${purpose}.${body}`))}`;
}

/**
 * Calls the hub server-to-server. Returns the JSON answer, or null on any failure within `waitMs`. Sign-in steps wait
 * up to 10 seconds (giving up early wastes the one-time ticket); checks made while a page loads pass a shorter wait.
 */
export async function hubCall<T = Record<string, unknown>>(path: string, purpose: string, claims: Record<string, unknown>, waitMs = 10000): Promise<T | null> {
  const token = signSiteCall(purpose, claims);
  if (!token) return null;
  try {
    const r = await fetch(`${HUB_URL}${path}`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ client: SSO_CLIENT, token }),
      cache: "no-store", signal: AbortSignal.timeout(waitMs),
    });
    return r.ok ? ((await r.json()) as T) : null;
  } catch {
    return null;
  }
}

/** The link cookie: { sub, uid, since, chk }, signed with this site's key so it can't be edited. */
export type Link = { sub: string; uid: string; since: number; chk: number };
export function signLink(l: Link): string | null {
  const key = secret();
  if (!key) return null;
  const body = b64(JSON.stringify(l));
  return `${body}.${b64(mac(key, `link.${body}`))}`;
}
export function readLink(value: string | undefined): Link | null {
  const key = secret();
  const [body, sig] = (value ?? "").split(".");
  if (!key || !body || !sig || !same(sig, b64(mac(key, `link.${body}`)))) return null;
  try {
    const l = JSON.parse(Buffer.from(body, "base64url").toString()) as Link;
    return typeof l.sub === "string" && typeof l.uid === "string" && typeof l.since === "number" && typeof l.chk === "number" ? l : null;
  } catch {
    return null;
  }
}

/** Reads the browser's `state.nonce` cookie and checks the state the hub sent back. */
export function checkState(cookie: string | undefined, state: string | null): { nonce: string } | null {
  const [s, n] = (cookie ?? "").split(".");
  return s && n && state && same(s, state) ? { nonce: n } : null;
}
export const nonceMatches = (a: string, b: unknown) => typeof b === "string" && same(a, b);

/** A path on this site, never another site (`//evil.com`). */
export const safePath = (p: string | null | undefined, fallback = "/") => (p && p.startsWith("/") && !p.startsWith("//") && !p.startsWith("/\\") ? p : fallback);

/** A return address from the hub: only this site's own pages. */
export function sitePath(raw: string | null, origin: string, fallback = "/") {
  try {
    const u = new URL(raw ?? fallback, origin);
    if ([origin, SITE_URL, "https://managerspizza.com"].includes(u.origin)) return safePath(u.pathname + u.search, fallback);
  } catch {}
  return fallback;
}
