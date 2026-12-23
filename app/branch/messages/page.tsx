import type { Metadata } from "next";
import Link from "next/link";
import { Bell, ChevronLeft, ChevronRight, Settings2 } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";
import { getAllBranches } from "@/lib/branches-db";
import { formatDate } from "@/lib/leads";
import { staffConversations } from "@/lib/messages-db";
import { handlerNames, needsOwnerRow, teamDb, teamLevel, teamStates, type TeamState } from "@/lib/team-inbox";
import { TEAM_LABELS, phTime } from "@/lib/team-labels";
import { AddMeAsOwner } from "@/components/messages/TeamPanel";
import { LiveChatList } from "@/components/messages/ChatSounds";

export const metadata: Metadata = { title: "Branch inbox", robots: { index: false } };
export const dynamic = "force-dynamic";

// Team inbox tabs (after 20261225000000). Before that update, the old Open / Done / All list shows.
const TEAM_TABS = [
  ["mine", "Mine"], ["waiting", "Waiting"], ["open", "All open"], ["follow", "Follow-ups"], ["done", "Done"],
] as const;
const OLD_TABS = [["open", "Open"], ["closed", "Done"], ["all", "All"]] as const;

export default async function InboxPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const v = await requireStaff("/branch/messages");
  const sp = await searchParams;
  const [all, branches, sb] = await Promise.all([staffConversations(v), getAllBranches(), teamDb()]);
  const inTeam = !!sb && v.roles.length > 0;
  const states = inTeam ? await teamStates(sb!, all.map((c) => c.id)) : new Map<string, TeamState>();
  const names = inTeam ? await handlerNames(sb!, [...states.values()].map((s) => s.assigned_to)) : new Map<string, string>();
  const show = sp.show ?? (inTeam ? "mine" : "open");
  const st = (id: string) => states.get(id);
  const isDone = (c: (typeof all)[number]) => c.status === "closed" || st(c.id)?.label === "done";

  let list = all;
  if (!inTeam) list = all.filter((c) => (show === "all" ? true : c.status === show));
  else if (show === "mine") list = all.filter((c) => st(c.id)?.assigned_to === v.id && !isDone(c));
  else if (show === "waiting") list = all.filter((c) => !st(c.id)?.assigned_to && !isDone(c));
  else if (show === "open") list = all.filter((c) => !isDone(c));
  else if (show === "follow") list = all.filter((c) => st(c.id)?.follow_up_at).sort((a, b) => st(a.id)!.follow_up_at!.localeCompare(st(b.id)!.follow_up_at!));
  else if (show === "done") list = all.filter(isDone);

  const ids = [...new Set(list.map((c) => c.user_id))];
  const { data: people } = ids.length ? await supabaseAdmin()!.from("profiles").select("id,full_name,business_name").in("id", ids) : { data: [] };
  const who = new Map((people ?? []).map((p) => [p.id, p]));
  const canManage = inTeam && (v.roles.some((r) => r.role === "branch_oic") || teamLevel(v, null) === "owner");
  const tabs = inTeam ? TEAM_TABS : OLD_TABS;
  const count = (id: string) =>
    id === "mine" ? all.filter((c) => st(c.id)?.assigned_to === v.id && !isDone(c)).length
    : id === "waiting" ? all.filter((c) => !st(c.id)?.assigned_to && !isDone(c)).length
    : id === "follow" ? all.filter((c) => st(c.id)?.follow_up_at && Date.parse(st(c.id)!.follow_up_at!) <= Date.now()).length : 0;

  return (
    <div className="container-x pb-16 pt-6 md:pt-10">
      <LiveChatList />
      <Link href="/branch" className="inline-flex min-h-12 items-center gap-1 text-sm font-medium text-muted hover:text-ink">
        <ChevronLeft size={16} aria-hidden /> Branch dashboard
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-3xl font-extrabold">{inTeam ? "Team inbox" : "Branch inbox"}</h1>
        {canManage && (
          <Link href="/branch/team" className="btn-ghost min-h-12"><Settings2 size={18} aria-hidden /> Quick replies and hours</Link>
        )}
      </div>
      {sb && needsOwnerRow(v) && <div className="mt-4"><AddMeAsOwner /></div>}
      <nav aria-label="Filter" className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {tabs.map(([id, label]) => (
          <Link key={id} href={`/branch/messages?show=${id}`} aria-current={show === id ? "page" : undefined}
            className={`inline-flex min-h-12 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-semibold ${show === id ? "border-ink bg-ink text-white" : "border-line bg-white"}`}>
            {label}
            {count(id) > 0 && <span className={`rounded-full px-1.5 text-xs ${show === id ? "bg-white text-ink" : "bg-brand-red-deep text-white"}`}>{count(id)}</span>}
          </Link>
        ))}
      </nav>
      {list.length === 0 ? (
        <p className="card mt-5 p-6 text-muted">
          {show === "mine" ? "No chats are yours right now. Open Waiting to pick one up: your first reply takes it." : "No conversations here."}
        </p>
      ) : (
        <ul className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-2">
          {list.map((c) => {
            const unread = c.last_message_at > c.staff_read_at;
            const p = who.get(c.user_id);
            const s = st(c.id);
            const label = inTeam ? TEAM_LABELS.find((l) => l.id === (s?.label ?? "new")) : null;
            const due = s?.follow_up_at && Date.parse(s.follow_up_at) <= Date.now();
            return (
              <li key={c.id}>
                <Link href={`/messages/${c.id}`} className="card flex min-h-16 items-center gap-3 p-4 hover:shadow-lift">
                  {unread && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-brand-red-deep" aria-label="Unread" />}
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2">
                      {label && <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${label.tone}`}>{label.label}</span>}
                      <span className={`min-w-0 truncate ${unread ? "font-bold" : "font-semibold"}`}>{c.subject}</span>
                    </p>
                    <p className="truncate text-sm text-muted">
                      {p?.full_name ?? "Customer"}{p?.business_name ? ` · ${p.business_name}` : ""} · {branches.find((b) => b.slug === c.branch_slug)?.city ?? "Head office"} · {formatDate(c.last_message_at, true)}
                    </p>
                    {inTeam && (
                      <p className="mt-0.5 truncate text-xs text-graphite">
                        {s?.assigned_to ? (s.assigned_to === v.id ? "You are handling this" : `${names.get(s.assigned_to) ?? "A teammate"} is handling this`) : "Nobody is handling this yet"}
                        {s?.follow_up_at && (
                          <span className={due ? "font-bold text-brand-red-deep" : ""}> · <Bell size={12} className="inline" aria-hidden /> {due ? "Follow up now" : "Follow up"} {phTime(s.follow_up_at)}{s.follow_up_note ? `: ${s.follow_up_note}` : ""}</span>
                        )}
                      </p>
                    )}
                  </div>
                  <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
