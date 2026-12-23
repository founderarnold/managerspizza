"use client";

import { useActionState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Bell, Loader2, StickyNote, UserRound, Users } from "lucide-react";
import { addMeAsOwner, addNote, handOver, moveBranch, setFollowUp, setLabel, takeChat } from "@/app/actions/team";
import { FormMessage, SubmitButton } from "@/components/dashboard/ui";
import { LEVEL_LABEL, TEAM_LABELS, phTime, toPhLocal, type TeamLabel, type TeamLevel } from "@/lib/team-labels";
import type { FormState } from "@/app/actions/auth";

export interface TeamPanelProps {
  conversationId: string;
  me: string;
  level: TeamLevel;
  label: TeamLabel;
  handler: { id: string; name: string } | null;
  followUp: { at: string; note: string | null } | null;
  members: { user_id: string; first_name: string; level: TeamLevel }[];
  notes: { id: number; kind: "note" | "event"; body: string; author: string | null; created_at: string }[];
  branches: { slug: string; city: string }[];
  branch: string | null;
  canTake: boolean;
}

const BIG = "min-h-12 !text-base";

/** Staff-only tools beside a chat: who handles it, label, follow-up, handover, branch and notes. */
export function TeamPanel(p: TeamPanelProps) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [hoState, hoAction] = useActionState<FormState, FormData>(handOver.bind(null, p.conversationId), null);
  const [fuState, fuAction] = useActionState<FormState, FormData>(setFollowUp.bind(null, p.conversationId), null);
  const [mvState, mvAction] = useActionState<FormState, FormData>(moveBranch.bind(null, p.conversationId), null);
  const [noteState, noteAction] = useActionState<FormState, FormData>(addNote.bind(null, p.conversationId), null);
  const mine = p.handler?.id === p.me;
  const canHandOver = p.level !== "agent" || mine;

  return (
    <aside className="card space-y-4 p-4" aria-label="Team tools (staff only)">
      <div className="flex items-start gap-3">
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-cream"><UserRound size={20} aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold uppercase tracking-wide text-muted">Handled by</p>
          <p className="font-bold">{p.handler ? (mine ? "You" : p.handler.name) : "Nobody yet"}</p>
          <p className="text-xs text-muted">You are {LEVEL_LABEL[p.level]}. The first reply takes the chat.</p>
        </div>
        {!mine && p.canTake && (
          <button type="button" className={`btn-dark ${BIG}`} disabled={busy}
            onClick={() => start(async () => { await takeChat(p.conversationId); router.refresh(); })}>
            {busy && <Loader2 size={16} className="animate-spin" aria-hidden />} {p.handler ? "Take over" : "Take it"}
          </button>
        )}
      </div>

      <fieldset>
        <legend className="mb-1.5 text-sm font-semibold">Label</legend>
        <div className="grid grid-cols-4 gap-1.5">
          {TEAM_LABELS.map((l) => (
            <button key={l.id} type="button" aria-pressed={p.label === l.id} disabled={busy}
              onClick={() => start(async () => { await setLabel(p.conversationId, l.id); router.refresh(); })}
              className={`min-h-12 rounded-xl border text-sm font-semibold ${p.label === l.id ? "border-ink bg-ink text-white" : `border-line ${l.tone}`}`}>
              {l.label}
            </button>
          ))}
        </div>
      </fieldset>

      <details className="rounded-xl border border-line p-3" open={!!p.followUp}>
        <summary className="flex min-h-10 cursor-pointer items-center gap-2 font-semibold">
          <Bell size={18} aria-hidden /> Follow-up{p.followUp ? `: ${phTime(p.followUp.at)}` : ""}
        </summary>
        <form action={fuAction} className="mt-2 space-y-2">
          <label className="label block">Day and time (Philippine time)
            <input type="datetime-local" name="at" required defaultValue={toPhLocal(p.followUp?.at)} className={`field ${BIG}`} />
          </label>
          <label className="label block">Short note
            <input name="note" maxLength={200} defaultValue={p.followUp?.note ?? ""} placeholder="e.g. Call about delivery" className={`field ${BIG}`} />
          </label>
          <div className="flex flex-wrap gap-2">
            <SubmitButton className={`btn-primary ${BIG}`}>Save follow-up</SubmitButton>
            {p.followUp && <button name="clear" value="1" formNoValidate className={`btn-ghost ${BIG}`}>Clear</button>}
          </div>
          <FormMessage state={fuState} />
        </form>
      </details>

      {canHandOver && (
        <form action={hoAction} className="space-y-2">
          <label className="label block">Hand over to
            <select name="to" className={`field ${BIG}`} defaultValue="">
              <option value="" disabled>Choose a teammate</option>
              {p.members.filter((m) => m.user_id !== p.handler?.id).map((m) => (
                <option key={m.user_id} value={m.user_id}>{m.user_id === p.me ? "Me" : m.first_name} ({LEVEL_LABEL[m.level]})</option>
              ))}
              {p.handler && <option value="team">Nobody: leave it for the team</option>}
            </select>
          </label>
          <SubmitButton className={`btn-ghost w-full ${BIG}`}><Users size={18} aria-hidden /> Hand over</SubmitButton>
          <FormMessage state={hoState} />
        </form>
      )}

      {p.level !== "agent" && (
        <form action={mvAction} className="space-y-2">
          <label className="label block">Send to another branch
            <select name="branch" className={`field ${BIG}`} defaultValue={p.branch ?? ""}>
              <option value="" disabled>Choose a branch</option>
              {p.branches.map((b) => <option key={b.slug} value={b.slug}>{b.city}</option>)}
            </select>
          </label>
          <SubmitButton className={`btn-ghost w-full ${BIG}`}>Send to branch</SubmitButton>
          <FormMessage state={mvState} />
        </form>
      )}

      <section aria-labelledby="notes-h">
        <h2 id="notes-h" className="flex items-center gap-2 font-bold"><StickyNote size={18} aria-hidden /> Staff notes</h2>
        <p className="text-xs text-muted">Only staff who can open this chat see these. The customer never does.</p>
        <ol className="mt-2 max-h-64 space-y-1.5 overflow-y-auto">
          {p.notes.length === 0 && <li className="text-sm text-muted">No notes yet.</li>}
          {p.notes.map((n) => (
            <li key={n.id} className={`rounded-xl px-3 py-2 text-sm ${n.kind === "event" ? "bg-cream text-graphite" : "bg-amber-50"}`}>
              {n.kind === "note" && <span className="font-semibold">{n.author ?? "Staff"}: </span>}{n.body}
              <span className="block text-[11px] text-muted">{phTime(n.created_at)}</span>
            </li>
          ))}
        </ol>
        <form action={noteAction} className="mt-2 space-y-2">
          <label className="sr-only" htmlFor="note-body">New staff note</label>
          <textarea id="note-body" name="body" rows={2} maxLength={2000} required placeholder="Add a note for the team" className={`field ${BIG}`} />
          <SubmitButton className={`btn-ghost w-full ${BIG}`}>Add note</SubmitButton>
          <FormMessage state={noteState} />
        </form>
      </section>
    </aside>
  );
}

/** For admins listed only in the ADMIN_EMAILS setting: one tap so the database knows them as Owner. */
export function AddMeAsOwner() {
  const [state, action] = useActionState<FormState, FormData>(async () => addMeAsOwner(), null);
  return (
    <form action={action} className="card space-y-2 border-amber-300 bg-amber-50 p-4">
      <p className="font-semibold">To use the Team inbox, add yourself as an Owner.</p>
      <p className="text-sm text-muted">You are an admin through the site settings, which the database cannot see. This adds an Admin staff role for you, so the database can check what you may open.</p>
      <SubmitButton className={`btn-dark ${BIG}`}>Add me as Owner</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}
