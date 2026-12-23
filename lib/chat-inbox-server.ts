import "server-only";
import { supabaseAdmin } from "@/lib/supabase-server";
import { hubCall, ssoEnabled } from "@/lib/flame-sso";
import { customerRow, customerUnread } from "@/lib/chat-inbox";

/**
 * FLAME PH Chat, Phase 2 (one inbox): tells flameph.org that a customer's chat with a branch changed, so it shows in the
 * customer's list at flameph.org/messages with the right unread count. Sends only which chat, its subject, the branch
 * name, the unread count and when it last changed. Never the messages themselves.
 * Only customers who signed in with FLAME PH (app_metadata.flame_sub) are reported. Never throws.
 */
export async function reportChat(conversationId: string): Promise<void> {
  try {
    const db = supabaseAdmin();
    if (!db || !ssoEnabled()) return;
    const { data: c } = await db.from("conversations")
      .select("id, user_id, subject, order_id, branch_slug, last_message_at, customer_read_at").eq("id", conversationId).maybeSingle();
    if (!c) return;
    const { data: u } = await db.auth.admin.getUserById(c.user_id);
    const sub = (u?.user?.app_metadata as { flame_sub?: unknown } | undefined)?.flame_sub;
    if (typeof sub !== "string") return;
    const [{ data: theirs }, { data: own }, { data: branch }] = await Promise.all([
      db.from("messages").select("created_at")
        .eq("conversation_id", c.id).eq("from_staff", true).gt("created_at", c.customer_read_at).limit(1000),
      db.from("messages").select("created_at")
        .eq("conversation_id", c.id).eq("from_staff", false).order("created_at", { ascending: false }).limit(1).maybeSingle(),
      c.branch_slug ? db.from("branches").select("name").eq("slug", c.branch_slug).maybeSingle() : Promise.resolve({ data: null }),
    ]);
    const unread = customerUnread((theirs ?? []).map((m) => m.created_at as string), c.customer_read_at, (own?.created_at as string | undefined) ?? null);
    const row = customerRow({ id: c.id, subject: c.subject, order_id: c.order_id, branchName: branch?.name ?? null, last_message_at: c.last_message_at }, sub, unread);
    await hubCall("/api/ecosystem/chat-threads", "chat-thread", { threads: [row] }, 5000);
  } catch {
    /* FLAME PH is a nice-to-have here */
  }
}
