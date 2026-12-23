import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { isChatLang, makeLimiter, translateText } from "@/lib/chat-translate";

// "Translate" on one message (FLAME PH Chat, Phase 6). Every chat here is between a customer and a branch.
// - The message is read with the signed-in person's own session (supabaseServer), so the database's chat rules
//   (20261223000000) decide: the customer, or staff of that branch. Never the server key: admins listed only in the
//   ADMIN_EMAILS setting (who read chats with the server key) and databases without those rules get nothing here.
// - The person must have said yes on their phone (consent: true). Nothing is saved: not the text, not the result.
// - Amounts, numbers, references, links and emails stay here (lib/chat-translate.ts).

const limit = makeLimiter();
const no = (code: string, status: number) => NextResponse.json({ ok: false, code }, { status, headers: { "cache-control": "no-store" } });

export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as { id?: unknown; target?: unknown; consent?: unknown } | null;
  if (!b || typeof b.id !== "string" || !/^\d{1,18}$/.test(b.id) || !isChatLang(b.target) || b.consent !== true) return no("bad_request", 400);
  const key = process.env.GOOGLE_TRANSLATE_API_KEY;
  if (!key) return no("off", 503);

  const sb = await supabaseServer();
  const { data: auth } = sb ? await sb.auth.getUser() : { data: { user: null } };
  if (!sb || !auth.user) return no("signed_out", 401);
  // Row level security: nothing comes back for a chat this person can't read.
  const { data: m } = await sb.from("messages").select("id, body, removed_at").eq("id", b.id).maybeSingle();
  const msg = m as { body: string | null; removed_at?: string | null } | null;
  if (!msg || msg.removed_at || !msg.body) return no("not_found", 404);
  if (!limit(auth.user.id)) return no("limit", 429);

  const r = await translateText(msg.body, b.target, key, { endpoint: process.env.NODE_ENV === "production" ? undefined : process.env.TRANSLATE_TEST_ENDPOINT });
  if (!r.ok) return no(r.code, r.code === "too_long" ? 413 : r.code === "unsafe" ? 422 : 502);
  return NextResponse.json(r, { headers: { "cache-control": "no-store" } });
}
