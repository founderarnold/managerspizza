import "server-only";
import { randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { safePath } from "./flame-core";

export * from "./flame-core";

/** Signs the visitor in as the account with this verified email, creating the sign-in if needed. */
export async function signInByEmail(admin: SupabaseClient, session: SupabaseClient, email: string, name?: string): Promise<{ ok: boolean; created: boolean }> {
  const created = await admin.auth.admin.createUser({ email, email_confirm: true, user_metadata: name ? { full_name: name } : {} });
  if (created.error && !/already|registered|exists/i.test(created.error.message)) return { ok: false, created: false };
  const link = await admin.auth.admin.generateLink({ type: "magiclink", email });
  const hash = link.data?.properties?.hashed_token;
  if (link.error || !hash) return { ok: false, created: false };
  const { data, error } = await session.auth.verifyOtp({ token_hash: hash, type: "magiclink" });
  if (error || !data.user) return { ok: false, created: false };
  // The hub proved this email. If the account here was made with a password and never verified, whoever chose that
  // password may not own the email, so the password is replaced (the owner can set a new one under My account).
  const meta = data.user.app_metadata ?? {};
  if (meta.email_unverified || !meta.flame_verified)
    await admin.auth.admin.updateUserById(data.user.id, {
      app_metadata: { ...meta, email_unverified: false, flame_verified: true },
      ...(meta.email_unverified ? { password: randomBytes(24).toString("base64url") } : {}),
    });
  return { ok: true, created: !created.error };
}

/**
 * Only emails proven by the hub are passed on to other FLAME PH sites. Accounts made here with a password (email not
 * checked) are not, until they sign in once with their FLAME PH account.
 */
export const emailProven = (appMeta: Record<string, unknown> | undefined) => appMeta?.flame_verified === true && !appMeta?.email_unverified;

/**
 * Start signing in with a FLAME PH account (non-silent): goes through /auth/flame/start, which keeps the one-time
 * browser check, then shows the FLAME PH login (email, Google or Facebook) on flameph.org if needed.
 */
export const hubLoginUrl = (next: string, auto?: "google" | "facebook") =>
  `/auth/flame/start?next=${encodeURIComponent(safePath(next))}${auto ? `&auto=${auto}` : ""}`;
