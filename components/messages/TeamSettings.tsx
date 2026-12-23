"use client";

import { useActionState, useState } from "react";
import { Trash2 } from "lucide-react";
import { deleteQuickReply, saveChatSettings, saveQuickReply } from "@/app/actions/team";
import { FormMessage, SubmitButton } from "@/components/dashboard/ui";
import { DAYS } from "@/lib/team-labels";
import type { FormState } from "@/app/actions/auth";
import type { ChatSettings, QuickReply } from "@/lib/team-inbox";

const BIG = "min-h-12 !text-base";

export function TeamSettingsForms({ b, replies, settings }: { b: string; replies: QuickReply[]; settings: ChatSettings | null }) {
  const [qrState, qrAction] = useActionState<FormState, FormData>(saveQuickReply, null);
  const [setState, setAction] = useActionState<FormState, FormData>(saveChatSettings, null);
  const [greetOn, setGreetOn] = useState(settings?.greeting_on ?? false);
  const [awayOn, setAwayOn] = useState(settings?.away_on ?? false);
  const hours = settings?.hours ?? null;

  return (
    <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2 lg:items-start">
      <section className="card p-4">
        <h2 className="text-lg font-bold">Quick replies</h2>
        <p className="text-sm text-muted">In a chat, type <b>/</b> and the shortcut, then tap the answer. <b>{"{name}"}</b> becomes the customer&apos;s first name.</p>
        <ul className="mt-3 space-y-2">
          {replies.length === 0 && <li className="text-sm text-muted">No quick replies yet.</li>}
          {replies.map((r) => (
            <li key={r.id} className="flex items-start gap-2 rounded-xl border border-line p-3">
              <div className="min-w-0 flex-1 text-sm"><b>/{r.shortcut}</b><p className="whitespace-pre-wrap break-words text-graphite">{r.body}</p></div>
              <form action={deleteQuickReply.bind(null, r.id)}>
                <button aria-label={`Remove /${r.shortcut}`} className="inline-flex h-12 w-12 items-center justify-center rounded-full text-brand-red-deep hover:bg-cream"><Trash2 size={18} aria-hidden /></button>
              </form>
            </li>
          ))}
        </ul>
        <form action={qrAction} className="mt-4 space-y-2">
          <input type="hidden" name="b" value={b} />
          <label className="label block">Shortcut
            <input name="shortcut" required maxLength={21} placeholder="price" autoCapitalize="none" className={`field ${BIG}`} />
          </label>
          <label className="label block">Reply
            <textarea name="body" required maxLength={1000} rows={3} placeholder="Hi {name}! Our 12-inch pizza box is ₱18 each, minimum 100." className={`field ${BIG}`} />
          </label>
          <SubmitButton className={`btn-primary ${BIG}`}>Add quick reply</SubmitButton>
          <FormMessage state={qrState} />
        </form>
      </section>

      <form action={setAction} className="card space-y-4 p-4">
        <input type="hidden" name="b" value={b} />
        <h2 className="text-lg font-bold">Greeting, away message and hours</h2>
        <fieldset className="space-y-2">
          <label className="flex min-h-12 items-center gap-3 font-semibold">
            <input type="checkbox" name="greeting_on" checked={greetOn} onChange={(e) => setGreetOn(e.target.checked)} className="h-6 w-6" /> Send a greeting
          </label>
          <p className="text-xs text-muted">Sent once, when a customer writes their first message in a chat.</p>
          <textarea name="greeting" maxLength={600} rows={2} defaultValue={settings?.greeting ?? ""} placeholder="Hi! Thanks for messaging Manager's Pizza. A branch staff member will reply soon." className={`field ${BIG}`} />
        </fieldset>
        <fieldset className="space-y-2">
          <label className="flex min-h-12 items-center gap-3 font-semibold">
            <input type="checkbox" name="away_on" checked={awayOn} onChange={(e) => setAwayOn(e.target.checked)} className="h-6 w-6" /> Send an away message outside opening hours
          </label>
          <p className="text-xs text-muted">At most once every 12 hours in a chat. No hours set: never sent.</p>
          <textarea name="away_message" maxLength={600} rows={2} defaultValue={settings?.away_message ?? ""} placeholder="We're closed now. We reply from 8 AM, Monday to Saturday." className={`field ${BIG}`} />
        </fieldset>
        <fieldset className="min-w-0">
          <legend className="font-semibold">Opening hours (Philippine time)</legend>
          <div className="mt-2 space-y-2">
            {DAYS.map(([d, name]) => {
              const h = hours?.[d];
              return (
                <div key={d} className="grid grid-cols-[5.25rem_minmax(0,1fr)_minmax(0,1fr)] items-center gap-2 sm:grid-cols-[7rem_minmax(0,1fr)_minmax(0,1fr)_auto]">
                  <span className="text-sm font-semibold">{name.slice(0, 3)}<span className="max-sm:sr-only">{name.slice(3)}</span></span>
                  <input type="time" name={`${d}_open`} aria-label={`${name} opens`} defaultValue={h?.open ?? (hours ? "" : d === "sun" ? "" : "08:00")} className={`field !mt-0 min-w-0 !px-2 ${BIG}`} />
                  <input type="time" name={`${d}_close`} aria-label={`${name} closes`} defaultValue={h?.close ?? (hours ? "" : d === "sun" ? "" : "17:00")} className={`field !mt-0 min-w-0 !px-2 ${BIG}`} />
                  <label className="col-span-3 flex min-h-12 items-center gap-2 text-sm sm:col-span-1">
                    <input type="checkbox" name={`${d}_closed`} defaultChecked={hours ? !h : d === "sun"} className="h-5 w-5" /> Closed
                  </label>
                </div>
              );
            })}
          </div>
        </fieldset>
        <SubmitButton className={`btn-primary ${BIG}`}>Save</SubmitButton>
        <FormMessage state={setState} />
      </form>
    </div>
  );
}
