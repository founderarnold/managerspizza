"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Camera, Loader2, SendHorizontal, X } from "lucide-react";
import { editMessage, removeMessage, sendMessage } from "@/app/actions/shop";
import type { Message } from "@/lib/messages-db";
import { scamHint } from "@/lib/scam-check";
import { playChatSound } from "@/lib/chat-sound";
import { ChatSoundToggle, OPEN_CHAT } from "@/components/messages/ChatSounds";

const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID()
  : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (Number(c) ^ (Math.random() * 16) >> (Number(c) / 4)).toString(16)));
const SCAM: Record<"payment" | "secret", string> = {
  payment: "Be careful: pay only through your official Manager's Pizza order and the payment methods on it. Never send money to a number or account given in chat unless you have checked it with the branch.",
  secret: "Never share a one-time code (OTP), PIN, CVV or password with anyone. Manager's Pizza never asks for these in chat.",
};

const time = (iso: string) =>
  new Date(iso).toLocaleString("en-PH", { timeZone: "Asia/Manila", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

const EDIT_MS = 15 * 60 * 1000;

/** Photos are made smaller on the phone before upload (longest side 1600 px, JPEG): faster on mobile data. */
async function shrinkPhoto(file: File): Promise<Blob> {
  if (/hei[cf]/i.test(file.type) || typeof createImageBitmap === "undefined") return file;
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const cv = document.createElement("canvas");
    cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
    cv.getContext("2d")!.drawImage(bmp, 0, 0, cv.width, cv.height);
    const out = await new Promise<Blob | null>((res) => cv.toBlob(res, "image/jpeg", 0.82));
    return out && out.size < file.size ? out : file;
  } catch { return file; }
}

/**
 * Chat bubbles with a composer. Polls for new messages every 6 seconds while the page is open.
 * Phase 3 (when `comforts` is on): send a photo, reply to one message, edit your message for 15 minutes, remove it.
 */
export function ChatView({ conversationId, initial, side, me, comforts = false }: { conversationId: string; initial: Message[]; side: "customer" | "staff"; me?: string; comforts?: boolean }) {
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editing, setEditing] = useState<Message | null>(null);
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [menuFor, setMenuFor] = useState<number | null>(null);
  const [menuAt, setMenuAt] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const sinceRef = useRef<string | null>(null);
  const [messages, setMessages] = useState<Message[]>(initial);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const endRef = useRef<HTMLDivElement>(null);
  const lastId = messages.length ? messages[messages.length - 1].id : 0;
  const lastIdRef = useRef(lastId);
  // One id per message until it is sent: tapping Send again after a failure can never make a second copy.
  const pendingId = useRef<string | null>(null);
  const draftKey = `mp_draft_${conversationId}`;
  useEffect(() => {
    try { const d = localStorage.getItem(draftKey); if (d) setText(d); } catch { /* private mode */ }
  }, [draftKey]);
  useEffect(() => {
    try { if (text.trim()) localStorage.setItem(draftKey, text); else localStorage.removeItem(draftKey); } catch { /* private mode */ }
  }, [draftKey, text]);
  lastIdRef.current = lastId;

  // Scroll only the message list, never the whole page: scrolling the page took people down to the footer when they
  // sent a message (owner, 22 Dec 2026).
  useEffect(() => {
    const list = endRef.current?.parentElement;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages.length]);

  // This chat is open: the site-wide alert stays quiet (this screen plays its own sound).
  useEffect(() => {
    OPEN_CHAT.id = conversationId;
    return () => { if (OPEN_CHAT.id === conversationId) OPEN_CHAT.id = null; };
  }, [conversationId]);

  useEffect(() => {
    let stop = false;
    const tick = async () => {
      if (document.hidden) return;
      try {
        const since = sinceRef.current ? `&since=${encodeURIComponent(sinceRef.current)}` : "";
        const r = await fetch(`/api/messages/${conversationId}?after=${lastIdRef.current}${since}`, { cache: "no-store" });
        if (!r.ok) return;
        const { messages: fresh, changed, now } = (await r.json()) as { messages: Message[]; changed?: Message[]; now?: string };
        if (now) sinceRef.current = now;
        // Edited or removed since the last check.
        if (!stop && changed?.length) setMessages((m) => m.map((x) => changed.find((c) => c.id === x.id) ?? x));
        if (!stop && fresh.length) {
          setMessages((m) => [...m, ...fresh.filter((f) => !m.some((x) => x.id === f.id))]);
          if (fresh.some((f) => (side === "staff" ? !f.from_staff : f.from_staff))) playChatSound("message");
        }
      } catch {}
    };
    const t = setInterval(tick, 6000);
    tick();
    return () => {
      stop = true;
      clearInterval(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId]);
  const refresh = async () => {
    const r = await fetch(`/api/messages/${conversationId}?after=${lastIdRef.current}`, { cache: "no-store" });
    if (r.ok) {
      const { messages: fresh } = (await r.json()) as { messages: Message[] };
      setMessages((m) => [...m, ...fresh.filter((f) => !m.some((x) => x.id === f.id))]);
    }
  };
  const saveEdit = () => {
    const m = editing;
    const body = text.trim();
    if (!m || !body) return;
    startTransition(async () => {
      const res = await editMessage(m.id, body);
      if (res?.error) return setError(res.error);
      setMessages((l) => l.map((x) => (x.id === m.id ? { ...x, body, edited_at: new Date().toISOString() } : x)));
      setEditing(null);
      setText("");
    });
  };
  const remove = (m: Message) => {
    setMenuFor(null);
    if (!window.confirm("Remove this message for both of you? It will show \"Message removed\".")) return;
    startTransition(async () => {
      const res = await removeMessage(m.id);
      if (res?.error) return setError(res.error);
      setMessages((l) => l.map((x) => (x.id === m.id ? { ...x, body: "Message removed", removed_at: new Date().toISOString(), photo_path: null, photo_url: null } : x)));
    });
  };
  const onPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (!/^image\/(jpeg|png|webp|heic|heif)$/i.test(f.type)) return setError("Please send a photo (JPG, PNG, WEBP or HEIC).");
    const blob = await shrinkPhoto(f);
    if (blob.size > 4 * 1024 * 1024) return setError("That photo is over 4 MB. Please send a smaller one.");
    setError(null);
    if (photo) URL.revokeObjectURL(photo.url);
    setPhoto({ blob, url: URL.createObjectURL(blob) });
  };
  const send = () => {
    if (editing) return saveEdit();
    const typed = text.trim();
    if (!typed && !photo) return;
    const body = typed || "📷 Photo";
    setError(null);
    startTransition(async () => {
      let photoPath: string | null = null;
      if (photo) {
        const fd = new FormData();
        fd.append("photo", new File([photo.blob], photo.blob.type === "image/jpeg" ? "photo.jpg" : "photo", { type: photo.blob.type || "image/jpeg" }));
        const up = await fetch(`/api/messages/${conversationId}/photo`, { method: "POST", body: fd }).catch(() => null);
        const j = up ? ((await up.json().catch(() => ({}))) as { path?: string; error?: string }) : {};
        if (!up?.ok || !j.path) return setError(j.error ?? "That photo didn't upload. Please try again.");
        photoPath = j.path;
      }
      pendingId.current ??= newId();
      const res = await sendMessage(conversationId, body, pendingId.current, comforts ? { replyTo: replyTo?.id ?? null, photoPath } : undefined);
      if (res?.error) return setError(res.error);
      pendingId.current = null;
      setText("");
      setReplyTo(null);
      if (photo) URL.revokeObjectURL(photo.url);
      setPhoto(null);
      playChatSound("sent");
      await refresh();
    });
  };
  const byId = new Map(messages.map((m) => [m.id, m]));

  return (
    <div className="card flex h-[calc(100dvh-15rem)] min-h-80 flex-col overflow-hidden md:h-[65vh]">
      <div className="flex-1 space-y-3 overflow-y-auto bg-cream/60 p-3 sm:p-4" aria-live="polite">
        {messages.map((m) => {
          const mine = side === "staff" ? m.from_staff : !m.from_staff;
          const gone = Boolean(m.removed_at);
          const quoted = m.reply_to ? byId.get(m.reply_to) : undefined;
          // Edit and remove: only the person who wrote it (a staff member's own messages, not their colleagues').
          const own = Boolean(me && m.sender_id === me);
          return (
            <div key={m.id} id={`m-${m.id}`} className={`relative flex ${mine ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 sm:max-w-[70%] ${gone ? "bg-white/70 italic text-muted" : mine ? "rounded-br-md bg-brand-red-deep text-white" : "rounded-bl-md bg-white shadow-soft"}`}>
                {!mine && <p className="mb-0.5 text-[11px] font-semibold text-brand-red-deep">{m.from_staff ? "Manager's Pizza" : "Customer"}</p>}
                {m.reply_to && !gone && (
                  <p className={`mb-1.5 line-clamp-2 rounded-lg border-l-4 border-amber-400 px-2 py-1 text-xs ${mine ? "bg-white/15" : "bg-cream"}`}>
                    {quoted ? (quoted.removed_at ? "Message removed" : quoted.body) : "Earlier message"}
                  </p>
                )}
                {m.photo_url && !gone && (
                  <a href={m.photo_url} target="_blank" rel="noopener noreferrer" aria-label="Open the photo full size" className="mb-1.5 block overflow-hidden rounded-xl">
                    {/* eslint-disable-next-line @next/next/no-img-element -- private one-hour link */}
                    <img src={m.photo_url} alt="Photo in this chat" loading="lazy" className="max-h-72 w-auto max-w-full object-contain" />
                  </a>
                )}
                {!(m.photo_url && m.body === "📷 Photo") && <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed">{m.body}</p>}
                <p className={`mt-1 text-right text-[11px] ${mine && !gone ? "text-white/70" : "text-muted"}`}>{time(m.created_at)}{m.edited_at && !gone ? " · Edited" : ""}</p>
                {!mine && !gone && scamHint(m.body) && (
                  <p role="note" className="mt-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">⚠️ {SCAM[scamHint(m.body)!]}</p>
                )}
              </div>
              {comforts && !gone && (
                <button type="button" onClick={() => { setMenuAt(Date.now()); setMenuFor(menuFor === m.id ? null : m.id); }} aria-haspopup="menu" aria-expanded={menuFor === m.id}
                  aria-label="Message options: reply, edit, remove" className={`inline-flex h-11 w-11 shrink-0 items-center justify-center self-end rounded-full text-lg font-bold text-muted hover:bg-white ${mine ? "order-first" : ""}`}>⋯</button>
              )}
              {menuFor === m.id && (
                <div role="menu" className={`absolute top-full z-10 mt-1 w-44 overflow-hidden rounded-2xl border border-line bg-white text-sm font-semibold shadow-lg ${mine ? "right-0" : "left-0"}`}>
                  <button type="button" role="menuitem" className="flex min-h-11 w-full items-center px-3 hover:bg-cream" onClick={() => { setMenuFor(null); setEditing(null); setReplyTo(m); }}>↩️ Reply</button>
                  {own && !m.photo_path && menuAt - new Date(m.created_at).getTime() < EDIT_MS && (
                    <button type="button" role="menuitem" className="flex min-h-11 w-full items-center px-3 hover:bg-cream" onClick={() => { setMenuFor(null); setReplyTo(null); setEditing(m); setText(m.body); }}>✏️ Edit</button>
                  )}
                  {own && <button type="button" role="menuitem" className="flex min-h-11 w-full items-center px-3 text-brand-red-deep hover:bg-cream" onClick={() => remove(m)}>🗑️ Remove</button>}
                </div>
              )}
            </div>
          );
        })}
        <div ref={endRef} />
      </div>
      {(replyTo || editing || photo) && (
        <div className="flex items-center gap-2 border-t border-line bg-white px-3 pt-2 text-sm">
          {photo && (
            // eslint-disable-next-line @next/next/no-img-element -- local preview of the picked photo
            <img src={photo.url} alt="Photo to send" className="h-14 w-14 rounded-lg object-cover" />
          )}
          <p className="line-clamp-2 min-w-0 flex-1 border-l-4 border-amber-400 pl-2">
            <span className="block text-xs font-bold">{editing ? "Editing your message" : replyTo ? "Replying to" : "Photo"}</span>
            {editing ? editing.body : replyTo ? (replyTo.removed_at ? "Message removed" : replyTo.body) : "Add a message, or tap Send."}
          </p>
          <button type="button" aria-label="Cancel" className="inline-flex h-11 w-11 items-center justify-center" onClick={() => {
            if (editing) { setEditing(null); setText(""); }
            else if (replyTo) setReplyTo(null);
            else if (photo) { URL.revokeObjectURL(photo.url); setPhoto(null); }
          }}><X size={18} aria-hidden /></button>
        </div>
      )}
      <form
        className="flex items-end gap-2 border-t border-line bg-white p-2 sm:p-3"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        {comforts && !editing && (
          <>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" className="sr-only" tabIndex={-1} aria-hidden onChange={onPick} />
            <button type="button" onClick={() => fileRef.current?.click()} aria-label="Send a photo" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-brand-red-deep hover:bg-cream"><Camera size={20} aria-hidden /></button>
          </>
        )}
        <label className="sr-only" htmlFor="chat-input">Message</label>
        <textarea
          id="chat-input"
          value={text}
          onChange={(e) => { setText(e.target.value); pendingId.current = null; }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && window.matchMedia("(min-width: 768px)").matches) {
              e.preventDefault();
              send();
            }
          }}
          rows={1}
          placeholder="Write a message…"
          className="max-h-40 min-h-11 flex-1 resize-none rounded-2xl border border-line px-3.5 py-2.5 text-base focus:border-ink focus:outline-none"
        />
        <button type="submit" disabled={pending || (!text.trim() && !photo)} aria-label={editing ? "Save edit" : "Send"} className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-red-deep text-white disabled:opacity-40">
          {pending ? <Loader2 size={18} className="animate-spin" /> : <SendHorizontal size={18} />}
        </button>
      </form>
      {error && <p role="alert" className="px-3 pb-2 text-sm text-brand-red-deep">{error}</p>}
      <div className="flex justify-end border-t border-line bg-white px-2"><ChatSoundToggle /></div>
    </div>
  );
}
