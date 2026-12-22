import { after as afterResponse, NextResponse } from "next/server";
import { reportChat } from "@/lib/chat-inbox-server";
import { getViewer } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";
import { chatDb, conversationRole, type Conversation } from "@/lib/messages-db";

export const dynamic = "force-dynamic";

/** New messages in a conversation after ?after=<message id>; marks the conversation read. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const v = await getViewer();
  const db = supabaseAdmin();
  const read = v ? await chatDb(v) : null;
  if (!v || !db || !read) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  // Read as the signed-in person: the database refuses chats outside their own (customer) or their branches (staff).
  const { data: c } = await read.from("conversations").select("*").eq("id", id).maybeSingle();
  const role = c ? conversationRole(v, c as Conversation) : null;
  if (!c || !role) return NextResponse.json({ error: "not found" }, { status: 404 });
  const after = Number(new URL(req.url).searchParams.get("after") ?? 0) || 0;
  const { data } = await read.from("messages").select("*").eq("conversation_id", id).gt("id", after).order("id").limit(200);
  await db.from("conversations").update(role === "staff" ? { staff_read_at: new Date().toISOString() } : { customer_read_at: new Date().toISOString() }).eq("id", id);
  // One inbox: the customer just read new replies, so their unread count on FLAME PH goes to 0. Only when something
  // was unread (this runs every few seconds while the chat is open).
  if (role === "customer" && c.last_message_at > c.customer_read_at) afterResponse(() => reportChat(id));
  return NextResponse.json({ messages: data ?? [], status: c.status }, { headers: { "cache-control": "no-store" } });
}
