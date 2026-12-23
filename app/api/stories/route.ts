import { NextResponse } from "next/server";
import { fetchSharedStories } from "@/lib/ecosystem-stories";

export const dynamic = "force-dynamic";

/** The shared stories again, for a home page whose copy was made while FLAME PH was slow (an empty row). */
export async function GET() {
  const stories = await fetchSharedStories();
  return NextResponse.json({ stories }, { headers: { "Cache-Control": stories.length ? "public, max-age=60" : "no-store" } });
}
