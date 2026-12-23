"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Camera, Loader2, Lock, SendHorizontal, X, Zap } from "lucide-react";
import { editMessage, removeMessage, sendMessage } from "@/app/actions/shop";
import { takeChat } from "@/app/actions/team";
import { fillQuickReply, matchQuickReplies } from "@/lib/team-labels";
import type { Message } from "@/lib/messages-db";
import { scamHint } from "@/lib/scam-check";
import { playChatSound } from "@/lib/chat-sound";
import { ChatSoundToggle, OPEN_CHAT } from "@/components/messages/ChatSounds";
import { askRecount } from "@/lib/unread-live";
import { TranslateButton, useChatT } from "@/components/messages/ChatLanguage";

const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID()
  : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (Number(c) ^ (Math.random() * 16) >> (Number(c) / 4)).toString(16)));
// Scam warnings come from the shared chat words (Phase 6): chat.scam_pay_site and chat.scam_secret_site.
const SITE = "Manager's Pizza";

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
export interface TeamChatProps {
  /** Someone else handles this chat: the reply box is closed until this person takes over. */
  locked: null | { name: string; canTake: boolean; waitMinutes: number };
  quickReplies: { shortcut: string; body: string }[];
  customerFirstName?: string | null;
}

export function ChatView({ conversationId, initial, side, me, comforts = false, translate = false, team }: {
  conversationId: string; initial: Message[]; side: "customer" | "staff"; me?: string; comforts?: boolean;
  /** Phase 6: "Translate" under the other side's messages (every chat here is a business chat), when the site has a key. */
  translate?: boolean;
  /** Team inbox (staff side, after 20261225000000): one person replies at a time, and quick replies with "/". */
  team?: TeamChatProps;
}) {
  const { t } = useChatT();
  const router = useRouter();
  const [taking, startTaking] = useTransition();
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
          askRecount(); // this check marked the new messages read: the badge drops now
          setMessages((m) => [...m, ...fresh.filter((f) => !m.some((x) => x.id === f.id))]);
          if (fresh.some((f) => (side === "staff" ? !f.from_staff : f.from_staff))) playChatSound("message");
        }
      } catch {}
    };
    const t = setInterval(tick, 6000);
    tick();
    askRecount(); // the page marked this chat read when it opened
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
    if (!window.confirm(t("chat.remove_confirm"))) return;
    startTransition(async () => {
      const res = await removeMessage(m.id);
      if (res?.error) return setError(res.error);
      setMessages((l) => l.map((x) => (x.id === m.id ? { ...x, body: t("chat.removed"), removed_at: new Date().toISOString(), photo_path: null, photo_url: null } : x)));
    });
  };
  const onPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (!/^image\/(jpeg|png|webp|heic|heif)$/i.test(f.type)) return setError(t("chat.photo_type"));
    const blob = await shrinkPhoto(f);
    if (blob.size > 4 * 1024 * 1024) return setError(t("chat.photo_too_big"));
    setError(null);
    if (photo) URL.revokeObjectURL(photo.url);
    setPhoto({ blob, url: URL.createObjectURL(blob) });
  };
  const send = () => {
    if (editing) return saveEdit();
    const typed = text.trim();
    if (!typed && !photo) return;
    const body = typed || "📷 Photo"; // the saved text stays the same in every language (it marks a photo-only message)
    setError(null);
    startTransition(async () => {
      let photoPath: string | null = null;
      if (photo) {
        const fd = new FormData();
        fd.append("photo", new File([photo.blob], photo.blob.type === "image/jpeg" ? "photo.jpg" : "photo", { type: photo.blob.type || "image/jpeg" }));
        const up = await fetch(`/api/messages/${conversationId}/photo`, { method: "POST", body: fd }).catch(() => null);
        const j = up ? ((await up.json().catch(() => ({}))) as { path?: string; error?: string }) : {};
        if (!up?.ok || !j.path) return setError(j.error ?? t("chat.photo_failed"));
        photoPath = j.path;
      }
      pendingId.current ??= newId();
      const res = await sendMessage(conversationId, body, pendingId.current, comforts ? { replyTo: replyTo?.id ?? null, photoPath } : undefined);
      if (res?.error) {
        if (/Take over/.test(res.error)) router.refresh(); // a teammate took the chat meanwhile: show who
        return setError(res.error);
      }
      pendingId.current = null;
      setText("");
      setReplyTo(null);
      if (photo) URL.revokeObjectURL(photo.url);
      setPhoto(null);
      playChatSound("sent");
      await refresh();
      askRecount(); // answering counts as read: the badge drops now
    });
  };
  const byId = new Map(messages.map((m) => [m.id, m]));
  const quick = team && !editing ? matchQuickReplies(text, team.quickReplies) : [];
  const take = () => startTaking(async () => {
    const res = await takeChat(conversationId);
    if (res?.error) return setError(res.error);
    setError(null);
    router.refresh();
  });
  // Who wrote a staff message: the customer sees "Ana · Manager's Pizza"; staff see a teammate's first name.
  const staffLabel = (m: Message) => {
    if (m.auto_kind) return side === "staff" ? (m.auto_kind === "greeting" ? "Automatic greeting" : "Automatic away message") : SITE;
    if (side === "customer") return m.staff_name ? `${m.staff_name} · ${SITE}` : SITE;
    return m.sender_id !== me && m.staff_name ? m.staff_name : null;
  };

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
                {!mine && <p className="mb-0.5 text-[11px] font-semibold text-brand-red-deep">{m.from_staff ? staffLabel(m) : t("chat.customer")}</p>}
                {mine && side === "staff" && staffLabel(m) && <p className="mb-0.5 text-[11px] font-semibold text-white/80">{staffLabel(m)}</p>}
                {m.reply_to && !gone && (
                  <p className={`mb-1.5 line-clamp-2 rounded-lg border-l-4 border-amber-400 px-2 py-1 text-xs ${mine ? "bg-white/15" : "bg-cream"}`}>
                    {quoted ? (quoted.removed_at ? t("chat.removed") : quoted.body) : t("chat.earlier_message")}
                  </p>
                )}
                {m.photo_url && !gone && (
                  <a href={m.photo_url} target="_blank" rel="noopener noreferrer" aria-label={t("chat.open_photo")} className="mb-1.5 block overflow-hidden rounded-xl">
                    {/* eslint-disable-next-line @next/next/no-img-element -- private one-hour link */}
                    <img src={m.photo_url} alt={t("chat.photo_alt")} loading="lazy" className="max-h-72 w-auto max-w-full object-contain" />
                  </a>
                )}
                {!(m.photo_url && m.body === "📷 Photo") && <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed">{m.body}</p>}
                <p className={`mt-1 text-right text-[11px] ${mine && !gone ? "text-white/70" : "text-muted"}`}>{time(m.created_at)}{m.edited_at && !gone ? ` · ${t("chat.edited")}` : ""}</p>
                {translate && !mine && !gone && !(m.photo_url && m.body === "📷 Photo") && <TranslateButton messageId={String(m.id)} />}
                {!mine && !gone && scamHint(m.body) && (
                  <p role="note" className="mt-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">⚠️ {t(scamHint(m.body) === "secret" ? "chat.scam_secret_site" : "chat.scam_pay_site", { site: SITE })}</p>
                )}
              </div>
              {comforts && !gone && (
                <button type="button" onClick={() => { setMenuAt(Date.now()); setMenuFor(menuFor === m.id ? null : m.id); }} aria-haspopup="menu" aria-expanded={menuFor === m.id}
                  aria-label={t("chat.options")} className={`inline-flex h-11 w-11 shrink-0 items-center justify-center self-end rounded-full text-lg font-bold text-muted hover:bg-white ${mine ? "order-first" : ""}`}>⋯</button>
              )}
              {menuFor === m.id && (
                <div role="menu" className={`absolute top-full z-10 mt-1 w-44 overflow-hidden rounded-2xl border border-line bg-white text-sm font-semibold shadow-lg ${mine ? "right-0" : "left-0"}`}>
                  <button type="button" role="menuitem" className="flex min-h-11 w-full items-center px-3 hover:bg-cream" onClick={() => { setMenuFor(null); setEditing(null); setReplyTo(m); }}>↩️ {t("chat.reply")}</button>
                  {own && !m.photo_path && menuAt - new Date(m.created_at).getTime() < EDIT_MS && (
                    <button type="button" role="menuitem" className="flex min-h-11 w-full items-center px-3 hover:bg-cream" onClick={() => { setMenuFor(null); setReplyTo(null); setEditing(m); setText(m.body); }}>✏️ {t("chat.edit")}</button>
                  )}
                  {own && <button type="button" role="menuitem" className="flex min-h-11 w-full items-center px-3 text-brand-red-deep hover:bg-cream" onClick={() => remove(m)}>🗑️ {t("chat.remove")}</button>}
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
            <img src={photo.url} alt={t("chat.photo")} className="h-14 w-14 rounded-lg object-cover" />
          )}
          <p className="line-clamp-2 min-w-0 flex-1 border-l-4 border-amber-400 pl-2">
            <span className="block text-xs font-bold">{editing ? t("chat.editing") : replyTo ? t("chat.replying_to_plain") : t("chat.photo")}</span>
            {editing ? editing.body : replyTo ? (replyTo.removed_at ? t("chat.removed") : replyTo.body) : t("chat.add_or_send")}
          </p>
          <button type="button" aria-label={t("chat.cancel")} className="inline-flex h-11 w-11 items-center justify-center" onClick={() => {
            if (editing) { setEditing(null); setText(""); }
            else if (replyTo) setReplyTo(null);
            else if (photo) { URL.revokeObjectURL(photo.url); setPhoto(null); }
          }}><X size={18} aria-hidden /></button>
        </div>
      )}
      {quick.length > 0 && (
        <ul className="max-h-48 overflow-y-auto border-t border-line bg-white" aria-label="Quick replies">
          {quick.map((q) => (
            <li key={q.shortcut}>
              <button type="button" onClick={() => setText(fillQuickReply(q.body, team?.customerFirstName))}
                className="flex min-h-12 w-full items-start gap-2 px-3 py-2 text-left text-sm hover:bg-cream">
                <Zap size={16} className="mt-0.5 shrink-0 text-amber-600" aria-hidden />
                <span className="min-w-0"><span className="font-bold">/{q.shortcut}</span> <span className="line-clamp-2 text-muted">{fillQuickReply(q.body, team?.customerFirstName)}</span></span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {team?.locked && !editing ? (
        <div className="flex flex-wrap items-center gap-2 border-t border-line bg-amber-50 p-3 text-sm" role="status">
          <Lock size={18} className="shrink-0 text-amber-800" aria-hidden />
          <p className="min-w-0 flex-1 font-semibold text-amber-900">
            {team.locked.name} is handling this chat.
            {!team.locked.canTake && <span className="block font-normal">You can take over after {team.locked.waitMinutes} quiet minute{team.locked.waitMinutes === 1 ? "" : "s"}, or ask your manager.</span>}
          </p>
          {team.locked.canTake && (
            <button type="button" onClick={take} disabled={taking} className="btn-dark min-h-12">
              {taking && <Loader2 size={16} className="animate-spin" aria-hidden />} Take over
            </button>
          )}
        </div>
      ) : (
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
            <button type="button" onClick={() => fileRef.current?.click()} aria-label={t("chat.send_photo")} className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-brand-red-deep hover:bg-cream"><Camera size={20} aria-hidden /></button>
          </>
        )}
        <label className="sr-only" htmlFor="chat-input">{t("chat.message")}</label>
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
          placeholder={team?.quickReplies.length ? `${t("chat.placeholder")} · / for quick replies` : t("chat.placeholder")}
          className="max-h-40 min-h-12 flex-1 resize-none rounded-2xl border border-line px-3.5 py-2.5 text-base focus:border-ink focus:outline-none"
        />
        <button type="submit" disabled={pending || (!text.trim() && !photo)} aria-label={editing ? t("chat.save_edit") : t("chat.send")} className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-red-deep text-white disabled:opacity-40">
          {pending ? <Loader2 size={18} className="animate-spin" /> : <SendHorizontal size={18} />}
        </button>
      </form>
      )}
      {error && <p role="alert" className="px-3 pb-2 text-sm text-brand-red-deep">{error}</p>}
      <div className="flex justify-end border-t border-line bg-white px-2"><ChatSoundToggle /></div>
    </div>
  );
}
