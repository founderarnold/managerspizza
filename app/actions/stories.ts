"use server";

import { hubCall } from "@/lib/flame-sso";
import { supabaseServer } from "@/lib/supabase/server";

/**
 * A heart or a reply on a FLAME PH story, from ManagersPizza.com (owner, 23 Dec 2026: interacting with stories here kept
 * opening flameph.org). This server signs the call with Manager's Pizza's own key and sends it to flameph.org's server,
 * which saves it as the member's own FLAME PH reaction or chat message, with every FLAME PH rule (blocks, limits,
 * blocked words). Only for a customer who signed in here with FLAME PH (app_metadata.flame_sub, set by the server at
 * sign-in; a customer cannot change it). Answers "ok" or a short code; never message text.
 */
export type StoryActionResult = "ok" | "signin" | "flame" | "failed" | "blocked" | "slow_down" | "words" | "not_found" | "off";

type Call = { action: "react"; post: string; kind: "like" | "love" | "helpful" } | { action: "unreact"; post: string } | { action: "reply"; post: string; text: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Only these three shapes, a real post id, Like/Love/Helpful, and a reply of 1 to 500 characters. */
function cleanCall(raw: unknown): Call | null {
  const r = (raw ?? {}) as Record<string, unknown>;
  const post = typeof r.post === "string" && UUID.test(r.post) ? r.post : null;
  if (!post) return null;
  if (r.action === "react") return r.kind === "like" || r.kind === "love" || r.kind === "helpful" ? { action: "react", post, kind: r.kind } : null;
  if (r.action === "unreact") return { action: "unreact", post };
  if (r.action === "reply") {
    const text = typeof r.text === "string" ? r.text.trim() : "";
    return text && text.length <= 500 ? { action: "reply", post, text } : null;
  }
  return null;
}

const CODES: Record<string, StoryActionResult> = {
  blocked: "blocked", message_rate_limit: "slow_down", new_conversation_limit: "slow_down", rate_limited: "slow_down",
  blocked_words: "words", not_found: "not_found", off: "off", unknown_member: "flame", not_active_member: "failed",
  moderator_mute: "failed", not_available: "failed",
};

export async function storyAction(raw: unknown): Promise<StoryActionResult> {
  const call = cleanCall(raw);
  if (!call) return "failed";
  const sb = await supabaseServer();
  const user = sb ? (await sb.auth.getUser()).data.user : null;
  if (!user) return "signin";
  const sub = (user.app_metadata as { flame_sub?: unknown } | undefined)?.flame_sub;
  if (typeof sub !== "string") return "flame";
  const answer = await hubCall<{ ok?: boolean; error?: string }>("/api/ecosystem/story-actions", "story-action", { sub, ...call }, 8000);
  if (answer?.ok === true) return "ok";
  return CODES[answer?.error ?? ""] ?? "failed";
}
