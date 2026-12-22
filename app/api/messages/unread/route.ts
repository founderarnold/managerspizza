import { NextResponse } from "next/server";
import { getViewer } from "@/lib/auth";
import { unreadCount } from "@/lib/messages-db";

export const dynamic = "force-dynamic";

/** Unread chats for the signed-in member, for the new-message sound (ChatAlerts). Nothing else. */
export async function GET() {
  const v = await getViewer().catch(() => null);
  const headers = { "cache-control": "no-store" };
  if (!v) return NextResponse.json({ signedIn: false }, { headers });
  return NextResponse.json({ signedIn: true, unread: await unreadCount(v).catch(() => 0) }, { headers });
}
