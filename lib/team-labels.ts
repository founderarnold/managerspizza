// Team inbox pieces that both the server and the phone use (no server-only code here).

export type TeamLevel = "owner" | "manager" | "agent";
export type TeamLabel = "new" | "quoted" | "paid" | "done";

export const TEAM_LABELS: { id: TeamLabel; label: string; tone: string }[] = [
  { id: "new", label: "New", tone: "bg-sky-100 text-sky-900" },
  { id: "quoted", label: "Quoted", tone: "bg-amber-100 text-amber-900" },
  { id: "paid", label: "Paid", tone: "bg-emerald-100 text-emerald-900" },
  { id: "done", label: "Done", tone: "bg-sand text-graphite" },
];

export const LEVEL_LABEL: Record<TeamLevel, string> = { owner: "Owner", manager: "Manager", agent: "Agent" };

export const DAYS = [
  ["mon", "Monday"], ["tue", "Tuesday"], ["wed", "Wednesday"], ["thu", "Thursday"], ["fri", "Friday"], ["sat", "Saturday"], ["sun", "Sunday"],
] as const;

/** Quick reply text with {name} filled in with the customer's first name (or "po" when we don't know it). */
export function fillQuickReply(body: string, customerFirstName?: string | null) {
  return body.replace(/\{name\}/g, customerFirstName?.trim() || "po");
}

/** Quick replies whose shortcut starts with what was typed after "/" (the whole box must be "/word"). */
export function matchQuickReplies<T extends { shortcut: string }>(text: string, list: T[]) {
  const m = /^\/([a-z0-9-]*)$/i.exec(text.trim());
  if (!m) return [];
  const q = m[1].toLowerCase();
  return list.filter((r) => r.shortcut.startsWith(q)).slice(0, 6);
}

/** Read the hours form: for each day, "open"/"close" as HH:MM, or nothing when closed. */
export function hoursFromForm(get: (k: string) => string | null): Record<string, { open: string; close: string }> {
  const out: Record<string, { open: string; close: string }> = {};
  const hhmm = /^([01]\d|2[0-3]):[0-5]\d$/;
  for (const [d] of DAYS) {
    if (get(`${d}_closed`)) continue;
    const open = (get(`${d}_open`) ?? "").trim();
    const close = (get(`${d}_close`) ?? "").trim();
    if (hhmm.test(open) && hhmm.test(close) && open < close) out[d] = { open, close };
  }
  return out;
}

/** Philippine time, for follow-ups and lists. */
export const phTime = (iso: string) =>
  new Date(iso).toLocaleString("en-PH", { timeZone: "Asia/Manila", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/** "2026-12-24T09:30" typed in a Philippine-time box, as a real time. */
export function fromPhLocal(s: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s)) return null;
  const d = new Date(`${s}:00+08:00`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** A real time shown in a Philippine-time box. */
export function toPhLocal(iso: string | null | undefined) {
  if (!iso) return "";
  const d = new Date(Date.parse(iso) + 8 * 3600 * 1000);
  return d.toISOString().slice(0, 16);
}

/** Database refusals in plain words. */
export function teamError(message: string | undefined, handler?: string | null) {
  const m = message ?? "";
  if (/chat_handled_by_other/.test(m)) return `${handler ?? "A teammate"} is handling this chat. Take over first to reply.`;
  if (/wait_to_take_over/.test(m)) return "A teammate replied in the last 15 minutes. You can take over after 15 quiet minutes, or ask your manager.";
  if (/not_on_team/.test(m)) return "That person is not on this branch's team.";
  if (/bad_branch/.test(m)) return "Please choose a branch from the list.";
  if (/not_allowed|permission|policy/.test(m)) return "You don't have access to do that.";
  return "That didn't save. Please try again.";
}

export const TAKE_OVER_MINUTES = 15;

type TakeState = { assigned_to: string | null; assigned_at: string | null; last_staff_reply_at: string | null } | undefined;
const quietSince = (s: NonNullable<TakeState>) => Math.max(Date.parse(s.assigned_at ?? "") || 0, Date.parse(s.last_staff_reply_at ?? "") || 0);

/** Can this person take the chat now? Owners and managers always; agents after 15 quiet minutes (same rule as the database). */
export function canTakeOver(level: TeamLevel | null, s: TakeState, me: string, now = Date.now()) {
  if (!level) return false;
  if (!s?.assigned_to || s.assigned_to === me || level !== "agent") return true;
  return now - quietSince(s) >= TAKE_OVER_MINUTES * 60 * 1000;
}

/** Minutes until an agent may take over (0 when they can). */
export function minutesUntilTakeOver(s: TakeState, now = Date.now()) {
  if (!s?.assigned_to) return 0;
  return Math.max(0, Math.ceil((quietSince(s) + TAKE_OVER_MINUTES * 60 * 1000 - now) / 60000));
}
