import "server-only";
import { cache } from "react";
import { supabaseAdmin } from "./supabase-server";
import { supabaseServer } from "./supabase/server";
import { ADMIN_ROLES, type Viewer } from "./auth";

export interface Conversation {
  id: string;
  user_id: string;
  branch_slug: string | null;
  order_id: string | null;
  subject: string;
  status: "open" | "closed";
  last_message_at: string;
  customer_read_at: string;
  staff_read_at: string;
  created_at: string;
}

export interface Message {
  id: number;
  conversation_id: string;
  sender_id: string | null;
  from_staff: boolean;
  body: string;
  created_at: string;
  // Phase 3 (20261224000000). Missing before that database update.
  client_id?: string | null;
  reply_to?: number | null;
  edited_at?: string | null;
  removed_at?: string | null;
  photo_path?: string | null;
  // Team inbox (20261225000000): the staff member's first name, and greeting / away messages.
  staff_name?: string | null;
  auto_kind?: "greeting" | "away" | null;
  /** Made by the server for people who can read this chat: a link to the photo that lasts an hour. */
  photo_url?: string | null;
}

export const CHAT_PHOTOS = "chat-photos";
export const EDIT_MINUTES = 15;

/** Adds a one-hour link to each photo (never for removed messages). The bucket is private; only the server signs. */
export async function withPhotoLinks(msgs: Message[]): Promise<Message[]> {
  const admin = supabaseAdmin();
  const paths = msgs.filter((m) => m.photo_path && !m.removed_at).map((m) => m.photo_path!);
  if (!admin || !paths.length) return msgs;
  const { data } = await admin.storage.from(CHAT_PHOTOS).createSignedUrls(paths, 3600);
  const url = new Map((data ?? []).map((d) => [d.path, d.signedUrl]));
  return msgs.map((m) => (m.photo_path && !m.removed_at ? { ...m, photo_url: url.get(m.photo_path) ?? null } : { ...m, photo_url: null }));
}

/**
 * The database client for READING chats (FLAME PH Chat, Phase 1). It acts as the signed-in person, so the database's
 * own rules decide which conversations they can see (customers: their own; staff: their branches, 20261223000000).
 * Two cases keep the server key, exactly as before: admins listed only in the ADMIN_EMAILS setting (they have no
 * staff role in the database), and a database that does not have the 20261223000000 update yet.
 * Writes (send, mark read, open or close) still go through the server after conversationRole() says yes.
 */
export const chatDb = cache(async (v: Viewer) => {
  const admin = supabaseAdmin();
  const inDbAsAdmin = v.roles.some((r) => ADMIN_ROLES.includes(r.role));
  if (v.isAdmin && !inDbAsAdmin) return admin;
  const sb = await supabaseServer();
  if (!sb) return admin;
  if (v.isStaff) {
    const { error } = await sb.rpc("chat_staff_can", { p_branch: null });
    if (error) return admin; // staff read rules not in this database yet
  }
  return sb;
});

/** Conversations in a staff member's inbox: their branches, or every one for admins. */
export async function staffConversations(v: Viewer, limit = 200) {
  const db = (await chatDb(v))!;
  let q = db.from("conversations").select("*").order("last_message_at", { ascending: false }).limit(limit);
  if (!v.isAdmin) q = q.in("branch_slug", v.staffBranches ?? []);
  const { data } = await q;
  return ((data ?? []) as Conversation[]).filter((c) => c.user_id !== v.id);
}

/** Unread conversations: as a customer, plus (for staff) the ones waiting in their inbox. */
export async function unreadCount(v: Viewer) {
  const db = await chatDb(v);
  if (!db) return 0;
  const { data: mine } = await db.from("conversations").select("last_message_at,customer_read_at").eq("user_id", v.id);
  let n = (mine ?? []).filter((c) => c.last_message_at > c.customer_read_at).length;
  if (v.isStaff) n += (await staffConversations(v, 500)).filter((c) => c.status === "open" && c.last_message_at > c.staff_read_at).length;
  return n;
}

/** Whether the viewer may read a conversation, and from which side. */
export function conversationRole(v: Viewer, c: Conversation): "customer" | "staff" | null {
  if (c.user_id === v.id) return "customer";
  if (v.isAdmin) return "staff";
  if (c.branch_slug && (v.staffBranches ?? []).includes(c.branch_slug)) return "staff";
  return null;
}
