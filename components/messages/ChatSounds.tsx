"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CHAT_SOUND_EVENT, chatSoundOn, playChatSound, primeChatSounds, setChatSound } from "@/lib/chat-sound";
import { RECOUNT_EVENT, UNREAD_EVENT, shareUnread, unreadFrom } from "@/lib/unread-live";

/** The chat open right now. ChatView sets it and plays its own sound, so the site-wide alert stays quiet. */
export const OPEN_CHAT = { id: null as string | null };

/**
 * Plays the "Flame spark" when a new chat message arrives while the member is anywhere on the site. Checks the unread
 * count every 30 seconds while the screen is on, when the member comes back to the tab or with Back, and right after a
 * chat screen marks a chat read or sends (askRecount). Each count is shared with the Messages badge, so the red
 * number follows at once instead of waiting for the next page.
 */
export function ChatAlerts() {
  useEffect(() => {
    primeChatSounds();
    let last: number | null = null;
    let stop = false;
    let busy = false;
    let again = false;
    const check = async (): Promise<void> => {
      if (stop || document.hidden) return;
      // One check at a time; a request that comes in meanwhile runs once more after it (so a read is never missed).
      if (busy) { again = true; return; }
      busy = true;
      try {
        const r = await fetch("/api/messages/unread", { cache: "no-store" });
        if (!r.ok) return;
        const j = (await r.json()) as { signedIn: boolean; unread?: number };
        if (!j.signedIn) { last = null; return; }
        const n = j.unread ?? 0;
        if (last !== null && n > last && !OPEN_CHAT.id) playChatSound("message");
        last = n;
        shareUnread(n);
      } catch {} finally {
        busy = false;
        if (again) { again = false; void check(); }
      }
    };
    void check();
    const t = window.setInterval(check, 30_000);
    const wake = () => { if (!document.hidden) void check(); };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("pageshow", wake);
    window.addEventListener(RECOUNT_EVENT, wake);
    return () => {
      stop = true;
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("pageshow", wake);
      window.removeEventListener(RECOUNT_EVENT, wake);
    };
  }, []);
  return null;
}

/** "Sounds on / off" switch for the chat screens. Kept on this device. */
export function ChatSoundToggle({ className = "" }: { className?: string }) {
  const [on, setOn] = useState(true);
  useEffect(() => {
    const read = () => setOn(chatSoundOn());
    read();
    window.addEventListener(CHAT_SOUND_EVENT, read);
    return () => window.removeEventListener(CHAT_SOUND_EVENT, read);
  }, []);
  return (
    <button type="button" aria-pressed={on} title={on ? "Turn chat sounds off" : "Turn chat sounds on"}
      onClick={() => { const next = !on; setChatSound(next); if (next) playChatSound("message"); }}
      className={`inline-flex min-h-11 items-center gap-1 rounded-full px-3 text-xs font-semibold text-muted hover:text-ink ${className}`}>
      <span aria-hidden>{on ? "🔔" : "🔕"}</span>{on ? "Sounds on" : "Sounds off"}
    </button>
  );
}

/**
 * Keeps a Messages list current: when the unread number changes (a reply came in, or a chat was read), and when the
 * page comes back with Back, the list is drawn again so its unread dots match the badge.
 */
export function LiveChatList() {
  const router = useRouter();
  useEffect(() => {
    let seen: number | null = null;
    const onCount = (e: Event) => {
      const n = unreadFrom(e);
      if (n === null) return;
      if (seen !== null && n !== seen) router.refresh();
      seen = n;
    };
    const onShow = (e: PageTransitionEvent) => { if (e.persisted) router.refresh(); };
    window.addEventListener(UNREAD_EVENT, onCount);
    window.addEventListener("pageshow", onShow);
    return () => { window.removeEventListener(UNREAD_EVENT, onCount); window.removeEventListener("pageshow", onShow); };
  }, [router]);
  return null;
}
