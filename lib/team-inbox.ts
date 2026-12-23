import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseServer } from "./supabase/server";
import { ADMIN_ROLES, type Viewer } from "./auth";
import { TEAM_LABELS, canTakeOver, minutesUntilTakeOver, type TeamLabel, type TeamLevel } from "./team-labels";

export { TEAM_LABELS, canTakeOver, minutesUntilTakeOver, type TeamLabel, type TeamLevel };

/**
 * Team inbox for branch staff (20261225000000). Everything here reads as the signed-in person, never with the
 * server key: the database decides which chats, notes and settings each person may see.
 */
export interface TeamState {
  conversation_id: string;
  assigned_to: string | null;
  assigned_at: string | null;
  label: TeamLabel;
  follow_up_at: string | null;
  follow_up_note: string | null;
  last_staff_reply_at: string | null;
}

export interface TeamNote {
  id: number;
  conversation_id: string;
  author_id: string | null;
  kind: "note" | "event";
  body: string;
  created_at: string;
}

export interface QuickReply {
  id: number;
  branch_slug: string | null;
  shortcut: string;
  body: string;
}

export interface ChatSettings {
  id: number;
  branch_slug: string | null;
  greeting_on: boolean;
  greeting: string | null;
  away_on: boolean;
  away_message: string | null;
  hours: Record<string, { open: string; close: string }> | null;
}

/** The team level the database will give this person for a branch (same rule as public.team_level). */
export function teamLevel(v: Viewer, branch: string | null): TeamLevel | null {
  if (v.roles.some((r) => ADMIN_ROLES.includes(r.role))) return "owner";
  if (!branch) return null;
  if (v.roles.some((r) => r.role === "branch_oic" && r.branch_slug === branch)) return "manager";
  if (v.roles.some((r) => (r.role === "staff" || r.role === "finance") && r.branch_slug === branch)) return "agent";
  return null;
}

/** An admin listed only in ADMIN_EMAILS: the database does not know them, so they add themselves as Owner first. */
export const needsOwnerRow = (v: Viewer) => v.isAdmin && !v.roles.some((r) => ADMIN_ROLES.includes(r.role));

/** The signed-in person's database client, when the team inbox update is on the database. */
export async function teamDb(): Promise<SupabaseClient | null> {
  const sb = await supabaseServer();
  if (!sb) return null;
  const { error } = await sb.from("chat_team_state").select("conversation_id").limit(1);
  return error ? null : sb;
}

export async function teamStates(sb: SupabaseClient, ids: string[]) {
  if (!ids.length) return new Map<string, TeamState>();
  const { data } = await sb.from("chat_team_state").select("*").in("conversation_id", ids);
  return new Map(((data ?? []) as TeamState[]).map((s) => [s.conversation_id, s]));
}

export async function handlerNames(sb: SupabaseClient, ids: (string | null | undefined)[]) {
  const uniq = [...new Set(ids.filter(Boolean))] as string[];
  if (!uniq.length) return new Map<string, string>();
  const { data } = await sb.rpc("team_handler_names", { p_users: uniq });
  return new Map(((data ?? []) as { user_id: string; first_name: string }[]).map((r) => [r.user_id, r.first_name]));
}

export async function teamMembers(sb: SupabaseClient, branch: string | null) {
  const { data } = await sb.rpc("team_members", { p_branch: branch });
  return (data ?? []) as { user_id: string; first_name: string; level: TeamLevel }[];
}

export async function chatNotes(sb: SupabaseClient, conversationId: string) {
  const { data } = await sb.from("chat_notes").select("*").eq("conversation_id", conversationId).order("id").limit(200);
  return (data ?? []) as TeamNote[];
}

/** Quick replies for a chat: the branch's own, then the ones for every branch. */
export async function quickReplies(sb: SupabaseClient, branch: string | null) {
  let q = sb.from("chat_quick_replies").select("id,branch_slug,shortcut,body").order("shortcut");
  q = branch ? q.or(`branch_slug.eq.${branch},branch_slug.is.null`) : q.is("branch_slug", null);
  const { data } = await q;
  const list = (data ?? []) as QuickReply[];
  // A branch's own shortcut wins over the all-branch one with the same name.
  return list.filter((r) => r.branch_slug || !list.some((o) => o.branch_slug && o.shortcut === r.shortcut));
}

export async function chatSettings(sb: SupabaseClient, branch: string | null) {
  const q = sb.from("chat_settings").select("*");
  const { data } = await (branch ? q.eq("branch_slug", branch) : q.is("branch_slug", null)).maybeSingle();
  return (data as ChatSettings | null) ?? null;
}
