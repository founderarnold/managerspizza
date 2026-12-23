"use server";

import { revalidatePath } from "next/cache";
import { getViewer } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";
import { needsOwnerRow, teamDb, teamLevel } from "@/lib/team-inbox";
import { fromPhLocal, hoursFromForm, teamError } from "@/lib/team-labels";
import { getBranches } from "@/lib/branches-db";
import type { FormState } from "./auth";

// Team inbox actions. They run as the signed-in person (the database checks who may do what, 20261225000000).
// The one exception is "Add me as Owner", which writes a staff role and is only for admins in ADMIN_EMAILS.

const str = (fd: FormData, k: string, max = 500) => String(fd.get(k) ?? "").trim().slice(0, max);
const NOT_READY: FormState = { error: "The Team inbox opens after a database update." };

async function run(fn: string, args: Record<string, unknown>, path: string): Promise<FormState> {
  const v = await getViewer();
  const sb = v ? await teamDb() : null;
  if (!v) return { error: "Please sign in again." };
  if (!sb) return NOT_READY;
  const { error } = await sb.rpc(fn, args);
  if (error) return { error: teamError(error.message) };
  revalidatePath(path);
  revalidatePath("/branch/messages");
  return { ok: "Saved." };
}

export async function takeChat(conversationId: string): Promise<FormState> {
  return run("team_take_chat", { p_conv: conversationId }, `/messages/${conversationId}`);
}

export async function handOver(conversationId: string, _: FormState, fd: FormData): Promise<FormState> {
  const to = str(fd, "to", 40);
  return run("team_hand_over", { p_conv: conversationId, p_to: to && to !== "team" ? to : null }, `/messages/${conversationId}`);
}

export async function setLabel(conversationId: string, label: string): Promise<FormState> {
  return run("team_set_label", { p_conv: conversationId, p_label: label }, `/messages/${conversationId}`);
}

export async function setFollowUp(conversationId: string, _: FormState, fd: FormData): Promise<FormState> {
  if (fd.get("clear")) return run("team_set_follow_up", { p_conv: conversationId, p_at: null, p_note: null }, `/messages/${conversationId}`);
  const at = fromPhLocal(str(fd, "at", 20));
  if (!at) return { error: "Please pick a day and time." };
  return run("team_set_follow_up", { p_conv: conversationId, p_at: at, p_note: str(fd, "note", 200) }, `/messages/${conversationId}`);
}

export async function moveBranch(conversationId: string, _: FormState, fd: FormData): Promise<FormState> {
  return run("team_move_branch", { p_conv: conversationId, p_branch: str(fd, "branch", 60) }, `/messages/${conversationId}`);
}

export async function addNote(conversationId: string, _: FormState, fd: FormData): Promise<FormState> {
  const v = await getViewer();
  const sb = v ? await teamDb() : null;
  if (!v) return { error: "Please sign in again." };
  if (!sb) return NOT_READY;
  const body = str(fd, "body", 2000);
  if (!body) return { error: "Please write the note." };
  const { error } = await sb.from("chat_notes").insert({ conversation_id: conversationId, author_id: v.id, body });
  if (error) return { error: teamError(error.message) };
  revalidatePath(`/messages/${conversationId}`);
  return { ok: "Note added. Only staff can see it." };
}

// ----- Team settings (managers for their branch, owners for every branch) -----

const branchOf = async (raw: string) => (raw === "all" ? null : (await getBranches()).some((b) => b.slug === raw) ? raw : undefined);

export async function saveQuickReply(_: FormState, fd: FormData): Promise<FormState> {
  const v = await getViewer();
  const sb = v ? await teamDb() : null;
  if (!v) return { error: "Please sign in again." };
  if (!sb) return NOT_READY;
  const branch = await branchOf(str(fd, "b", 60));
  if (branch === undefined) return { error: "Please choose a branch from the list." };
  const shortcut = str(fd, "shortcut", 20).replace(/^\//, "").toLowerCase();
  const body = str(fd, "body", 1000);
  if (!/^[a-z0-9-]{1,20}$/.test(shortcut)) return { error: "Shortcut: one short word, letters and numbers only (for example price)." };
  if (!body) return { error: "Please write the reply." };
  const { error } = await sb.from("chat_quick_replies").insert({ branch_slug: branch, shortcut, body, created_by: v.id });
  if (error) return { error: /duplicate|unique/i.test(error.message) ? `/${shortcut} is already used here. Remove the old one first.` : teamError(error.message) };
  revalidatePath("/branch/team");
  return { ok: `Saved. Type /${shortcut} in a chat to use it.` };
}

export async function deleteQuickReply(id: number) {
  const sb = (await getViewer()) ? await teamDb() : null;
  if (!sb) return;
  await sb.from("chat_quick_replies").delete().eq("id", id);
  revalidatePath("/branch/team");
}

export async function saveChatSettings(_: FormState, fd: FormData): Promise<FormState> {
  const v = await getViewer();
  const sb = v ? await teamDb() : null;
  if (!v) return { error: "Please sign in again." };
  if (!sb) return NOT_READY;
  const branch = await branchOf(str(fd, "b", 60));
  if (branch === undefined) return { error: "Please choose a branch from the list." };
  const row = {
    branch_slug: branch,
    greeting_on: fd.get("greeting_on") === "on",
    greeting: str(fd, "greeting", 600) || null,
    away_on: fd.get("away_on") === "on",
    away_message: str(fd, "away_message", 600) || null,
    hours: hoursFromForm((k) => (fd.get(k) == null ? null : String(fd.get(k)))),
    updated_by: v.id,
    updated_at: new Date().toISOString(),
  };
  if (row.greeting_on && !row.greeting) return { error: "Please write the greeting, or turn it off." };
  if (row.away_on && !row.away_message) return { error: "Please write the away message, or turn it off." };
  const q = sb.from("chat_settings").select("id");
  const { data: old } = await (branch ? q.eq("branch_slug", branch) : q.is("branch_slug", null)).maybeSingle();
  const { error } = old ? await sb.from("chat_settings").update(row).eq("id", old.id) : await sb.from("chat_settings").insert(row);
  if (error) return { error: teamError(error.message) };
  revalidatePath("/branch/team");
  return { ok: "Saved." };
}

/** An admin listed only in ADMIN_EMAILS adds themself as Owner, so the database knows them. */
export async function addMeAsOwner(): Promise<FormState> {
  const v = await getViewer();
  const db = supabaseAdmin();
  if (!v || !db || !needsOwnerRow(v)) return { error: "You don't have access to do that." };
  const { error } = await db.from("staff_roles").insert({ user_id: v.id, role: "admin", branch_slug: null });
  if (error && !/duplicate|unique/i.test(error.message)) return { error: "That didn't save. Please try again." };
  await db.from("audit_log").insert({ actor: v.id, action: "grant_role", entity: "staff_roles", entity_id: v.email, after: { role: "admin", why: "team inbox owner" } });
  revalidatePath("/branch/messages");
  return { ok: "Done. You are an Owner in the Team inbox." };
}

