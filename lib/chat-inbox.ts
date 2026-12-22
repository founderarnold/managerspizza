// FLAME PH Chat, Phase 2 (one inbox): the short row flameph.org/messages shows for a customer's chat with a branch.
// Pure functions, no imports, so tests can run them directly.

const clip = (v: string, max: number) => v.replace(/\s+/g, " ").trim().slice(0, max) || "Chat";
// FLAME PH refuses titles with web addresses or markup; strip them rather than lose the row.
const plain = (v: string, max: number) => clip(v.replace(/https?:\/\/\S+|www\.\S+|[<>@]/gi, " ").replace(/\.(com|org|net|ph|io|co)\b/gi, " "), max);

export type ChatInfo = { id: string; subject: string; order_id: string | null; branchName: string | null; last_message_at: string };

/** The customer's row. Branch staff share one branch inbox here, so only the customer's side goes to FLAME PH. */
export function customerRow(c: ChatInfo, sub: string, unread: number) {
  return {
    sub,
    ref: `conv:${c.id}`,
    kind: c.order_id ? "order" : "branch",
    title: plain(c.subject, 100),
    other: plain(c.branchName ? `Manager's Pizza ${c.branchName}` : "Manager's Pizza", 80),
    path: `/messages/${c.id}`,
    business: false,
    unread: Math.max(0, Math.min(999, Math.floor(unread))),
    last_at: new Date(c.last_message_at).toISOString(),
  };
}
