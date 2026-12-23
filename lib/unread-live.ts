// Live unread number for the Messages badge (23 Dec 2026). Before this, the red number in the top bar and the bottom
// tabs only changed when you moved to another page, so it stayed up after you read or answered a chat.
// ChatAlerts (components/messages/ChatSounds.tsx) checks the count and shares it with this window event; the badge and
// the Messages lists listen. A chat screen asks for a fresh count right after it marks the chat read or sends.

export const UNREAD_EVENT = "mp:unread";
export const RECOUNT_EVENT = "mp:recount";

/** Ask for a fresh unread number now (after reading or sending). Safe on the server: does nothing there. */
export function askRecount() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(RECOUNT_EVENT));
}

/** Share the latest unread number with the badge and the lists. */
export function shareUnread(n: number) {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(UNREAD_EVENT, { detail: n }));
}

/** The number a listener got, or null when the event carried none. */
export function unreadFrom(e: Event): number | null {
  const n = (e as CustomEvent).detail;
  return typeof n === "number" && Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
}
