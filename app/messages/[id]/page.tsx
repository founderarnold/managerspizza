import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, Package, Phone } from "lucide-react";
import { requireViewer } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";
import { getAllBranches } from "@/lib/branches-db";
import { chatDb, conversationRole, withPhotoLinks, type Conversation, type Message } from "@/lib/messages-db";
import { setConversationStatus } from "@/app/actions/shop";
import { ChatView } from "@/components/messages/ChatView";
import { reportChat } from "@/lib/chat-inbox-server";
import { after } from "next/server";
import { ChatLangPicker, ChatWordsProvider } from "@/components/messages/ChatLanguage";
import { getChatWords, translateConfigured } from "@/lib/chat-words";
import { canTakeOver, chatNotes, handlerNames, minutesUntilTakeOver, needsOwnerRow, quickReplies, teamDb, teamLevel, teamMembers, teamStates } from "@/lib/team-inbox";
import { TEAM_LABELS } from "@/lib/team-labels";
import { AddMeAsOwner, TeamPanel, type TeamPanelProps } from "@/components/messages/TeamPanel";
import type { TeamChatProps } from "@/components/messages/ChatView";

export const metadata: Metadata = { title: "Conversation", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const v = await requireViewer(`/messages/${id}`);
  const db = supabaseAdmin()!;
  const read = (await chatDb(v))!; // the signed-in person's own rules (FLAME PH Chat, Phase 1)
  const { data } = await read.from("conversations").select("*").eq("id", id).maybeSingle();
  const c = data as Conversation | null;
  const side = c ? conversationRole(v, c) : null;
  if (!c || !side) notFound();
  const [{ data: msgs }, branches, { data: customer }, { data: order }] = await Promise.all([
    read.from("messages").select("*").eq("conversation_id", id).order("id").limit(500),
    getAllBranches(),
    side === "staff" ? db.from("profiles").select("full_name,mobile,business_name").eq("id", c.user_id).maybeSingle() : Promise.resolve({ data: null }),
    c.order_id ? db.from("orders").select("id,reference").eq("id", c.order_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  await db.from("conversations").update(side === "staff" ? { staff_read_at: new Date().toISOString() } : { customer_read_at: new Date().toISOString() }).eq("id", id);
  // One inbox: the customer opened the chat, so their unread count on FLAME PH goes to 0. Sent on every open (not only
  // when this site saw something unread), so a count FLAME PH still shows from before is put right too.
  if (side === "customer") after(() => reportChat(id));
  const branch = branches.find((b) => b.slug === c.branch_slug);
  // Phase 3 (20261224000000) is on the database when the new columns are there.
  const comforts = !(await db.from("messages").select("removed_at").limit(1)).error;
  // Phase 6: chat words in English, Taglish or Bisaya; Translate (every chat here is with a branch: a business chat).
  const { lang, words, t } = await getChatWords();
  const translate = translateConfigured();
  // Team inbox (20261225000000), staff side only. Read as the signed-in person: the database decides.
  const sb = side === "staff" ? await teamDb() : null;
  const level = sb ? teamLevel(v, c.branch_slug) : null;
  let panel: TeamPanelProps | null = null;
  let team: TeamChatProps | undefined;
  if (sb && level) {
    const [states, notes, members, quick] = await Promise.all([teamStates(sb, [c.id]), chatNotes(sb, c.id), teamMembers(sb, c.branch_slug), quickReplies(sb, c.branch_slug)]);
    const s = states.get(c.id);
    const names = await handlerNames(sb, [s?.assigned_to, ...notes.map((n) => n.author_id)]);
    const handler = s?.assigned_to ? { id: s.assigned_to, name: names.get(s.assigned_to) ?? "A teammate" } : null;
    const canTake = canTakeOver(level, s, v.id);
    panel = {
      conversationId: c.id, me: v.id, level, label: s?.label ?? "new", handler, canTake,
      followUp: s?.follow_up_at ? { at: s.follow_up_at, note: s.follow_up_note } : null,
      members, branch: c.branch_slug, branches: branches.map((b) => ({ slug: b.slug, city: b.city })),
      notes: notes.map((n) => ({ id: n.id, kind: n.kind, body: n.body, created_at: n.created_at, author: n.author_id ? names.get(n.author_id) ?? null : null })),
    };
    team = {
      locked: handler && handler.id !== v.id ? { name: handler.name, canTake, waitMinutes: minutesUntilTakeOver(s) } : null,
      quickReplies: quick.map((q) => ({ shortcut: q.shortcut, body: q.body })),
      customerFirstName: customer?.full_name?.trim().split(/\s+/)[0] ?? null,
    };
  }
  const label = panel ? TEAM_LABELS.find((l) => l.id === panel.label) : null;

  return (
    <ChatWordsProvider lang={lang} words={words}>
    <div className="container-x pb-24 pt-4 md:pb-16 md:pt-8">
      <Link href={side === "staff" ? "/branch/messages" : "/messages"} className="inline-flex items-center gap-1 text-sm font-medium text-muted hover:text-ink">
        <ChevronLeft size={16} aria-hidden /> {side === "staff" ? t("chat.branch_inbox") : t("chat.messages")}
      </Link>
      <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold">{c.subject}</h1>
          <p className="text-sm text-muted">
            {side === "staff" && customer ? `${customer.full_name}${customer.business_name ? ` · ${customer.business_name}` : ""} · ` : ""}
            {branch ? t("chat.branch_of", { city: branch.city }) : t("chat.head_office")}
            {c.status === "closed" ? ` · ${t("chat.closed")}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {order && (
            <Link href={side === "staff" ? `/branch/orders/${order.id}` : `/orders/${order.reference}`} className="btn-ghost !min-h-10 !py-2 text-sm">
              <Package size={16} aria-hidden /> {order.reference}
            </Link>
          )}
          {side === "staff" && customer && (
            <a href={`tel:${customer.mobile.replace(/\s+/g, "")}`} className="btn-ghost !min-h-10 !py-2 text-sm"><Phone size={16} aria-hidden /> {t("chat.call")}</a>
          )}
          {side === "staff" && (
            <form action={setConversationStatus.bind(null, c.id, c.status === "open" ? "closed" : "open")}>
              <button className="btn-ghost !min-h-10 !py-2 text-sm" type="submit">{c.status === "open" ? t("chat.mark_done") : t("chat.reopen")}</button>
            </form>
          )}
        </div>
      </div>
      {panel && (
        <a href="#team" className="mt-3 flex min-h-12 items-center gap-2 rounded-xl border border-line bg-white px-3 text-sm lg:hidden">
          <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${label?.tone ?? ""}`}>{label?.label}</span>
          <span className="min-w-0 flex-1 truncate">Handled by <b>{panel.handler ? (panel.handler.id === v.id ? "you" : panel.handler.name) : "nobody yet"}</b>{panel.notes.some((n) => n.kind === "note") ? ` · ${panel.notes.filter((n) => n.kind === "note").length} notes` : ""}</span>
          <span className="font-semibold text-brand-red-deep">Team tools ↓</span>
        </a>
      )}
      {side === "staff" && sb && !level && needsOwnerRow(v) && <div className="mt-4"><AddMeAsOwner /></div>}
      <div className={panel ? "mt-4 grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start" : "mt-4"}>
        <div>
          <ChatView conversationId={c.id} me={v.id} initial={await withPhotoLinks((msgs ?? []) as Message[])} side={side}
            comforts={comforts} translate={translate} team={team} />
          <ChatLangPicker translate={translate} className="mt-3" />
        </div>
        {panel && <div id="team" className="scroll-mt-4"><TeamPanel {...panel} /></div>}
      </div>
    </div>
    </ChatWordsProvider>
  );
}
