"use client";
import { useEffect, useState } from "react";
import { CHAT_SOUND_EVENT, chatSoundOn, playChatSound, primeChatSounds, setChatSound } from "@/lib/chat-sound";

/** The chat open right now. ChatView sets it and plays its own sound, so the site-wide alert stays quiet. */
export const OPEN_CHAT = { id: null as string | null };

/**
 * Plays the "Flame spark" when a new chat message arrives while the member is anywhere on the site. Checks the unread
 * count every 30 seconds while the screen is on (and when the member comes back to the tab). Signed out: stops.
 */
export function ChatAlerts() {
  useEffect(() => {
    primeChatSounds();
    let last: number | null = null;
    let stop = false;
    const check = async () => {
      if (stop || document.hidden) return;
      try {
        const r = await fetch("/api/messages/unread", { cache: "no-store" });
        if (!r.ok) return;
        const j = (await r.json()) as { signedIn: boolean; unread?: number };
        if (!j.signedIn) { last = null; return; }
        const n = j.unread ?? 0;
        if (last !== null && n > last && !OPEN_CHAT.id) playChatSound("message");
        last = n;
      } catch {}
    };
    void check();
    const t = window.setInterval(check, 30_000);
    const wake = () => { if (!document.hidden) void check(); };
    document.addEventListener("visibilitychange", wake);
    return () => { stop = true; window.clearInterval(t); document.removeEventListener("visibilitychange", wake); };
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
