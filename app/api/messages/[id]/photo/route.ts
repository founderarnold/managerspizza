import { NextResponse } from "next/server";
import { getViewer } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";
import { CHAT_PHOTOS, conversationRole, type Conversation } from "@/lib/messages-db";

export const dynamic = "force-dynamic";

const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "image/heif": "heic" };
const MAX = 4 * 1024 * 1024; // Vercel limits a request to about 4.5 MB; photos are made smaller on the phone first.

/**
 * Upload one chat photo (FLAME PH Chat, Phase 3). Only someone who can read this chat may upload into it. The file goes
 * into the private chat-photos bucket as <conversation id>/<random id>.<ext>, and the phone then sends the message with
 * that path. Photos open only through one-hour links the server makes for people in the chat.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const v = await getViewer();
  const db = supabaseAdmin();
  if (!v || !db) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  const { data: c } = await db.from("conversations").select("*").eq("id", id).maybeSingle();
  if (!c || !conversationRole(v, c as Conversation)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const form = await req.formData().catch(() => null);
  const file = form?.get("photo");
  if (!(file instanceof File)) return NextResponse.json({ error: "Please choose a photo." }, { status: 400 });
  const ext = TYPES[file.type.split(";")[0].trim().toLowerCase()];
  if (!ext) return NextResponse.json({ error: "Please send a photo (JPG, PNG, WEBP or HEIC)." }, { status: 400 });
  if (file.size > MAX) return NextResponse.json({ error: "That photo is over 4 MB. Please send a smaller one." }, { status: 400 });
  if (file.size === 0) return NextResponse.json({ error: "That photo is empty." }, { status: 400 });
  const path = `${c.id}/${crypto.randomUUID()}.${ext}`;
  const { error } = await db.storage.from(CHAT_PHOTOS).upload(path, file, { contentType: file.type, upsert: false });
  if (error) return NextResponse.json({ error: "That photo didn't upload. Please try again." }, { status: 500 });
  return NextResponse.json({ path });
}
