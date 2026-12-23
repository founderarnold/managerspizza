"use client";

import { ImagePlus, Plus, User } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import "@/lib/story-viewer.js";
import { storyAction, type StoryActionResult } from "@/app/actions/stories";
import { CREATE_STORY_URL, cleanStories, storyPostId, type SharedStory, type StoryItem } from "@/lib/ecosystem-stories";

// What the member sees when a heart or a reply can't be saved (23 Dec 2026). Never a jump to flameph.org.
const SAY: Record<Exclude<StoryActionResult, "ok">, string> = {
  signin: "Please sign in to react or reply.",
  flame: "Sign in with your FLAME PH account to react or reply to stories.",
  failed: "Not sent. Please check your connection and try again.",
  blocked: "You can't react or reply to this member.",
  slow_down: "You're replying very fast. Please wait a few minutes.",
  words: "Your reply has words FLAME PH doesn't allow. Please change it.",
  not_found: "This story is no longer available.",
  off: "Story replies are paused for now. Please try again later.",
};
const say = (r: StoryActionResult): true | string => (r === "ok" ? true : SAY[r]);

type Viewer = { open(o: Record<string, unknown>): boolean; seen(id: string): boolean; allSeen(ids: string[]): boolean };
const viewer = () => (typeof window === "undefined" ? null : (window as unknown as { FlameStoryViewer?: Viewer }).FlameStoryViewer ?? null);

/**
 * Home top like flameph.org's (owner, 20 Dec 2026): "What's your next move?" with a photo button, then Stories:
 * Create story first, then FLAME PH posts their authors chose to also show on ManagersPizza.com. Tapping a story
 * opens it full screen (22 Dec 2026, lib/story-viewer.js, the same viewer as flameph.org): several stories per member,
 * sounds. Since 23 Dec 2026 (owner: stories must work like flameph.org's, with no flameph.org screen popping up) a heart
 * or a reply is sent by this site's server to flameph.org's (app/actions/stories.ts), and the member stays here.
 * An empty row (FLAME PH was slow when the page was made) asks again from the page.
 */
export function EcosystemStories({ stories: first }: { stories: SharedStory[] }) {
  const [stories, setStories] = useState(first);
  const [retrying, setRetrying] = useState(first.length === 0);
  useEffect(() => {
    if (first.length) return;
    let live = true;
    fetch("/api/stories", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { if (live && j) setStories(cleanStories(j)); })
      .catch(() => {})
      .finally(() => { if (live) setRetrying(false); });
    return () => { live = false; };
  }, [first.length]);
  const [seen, setSeen] = useState<Record<string, boolean>>({});
  const refresh = () => {
    const v = viewer();
    if (v) setSeen(Object.fromEntries(stories.map((s) => [s.id, v.allSeen(s.items.map((i) => i.id))])));
  };
  // Seen rings come from this device only, after the page has loaded.
  useEffect(() => {
    const id = requestAnimationFrame(refresh);
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stories]);
  const show = (n: number) => {
    const v = viewer();
    if (!v) return;
    const start = Math.max(0, stories[n].items.findIndex((i) => !v.seen(i.id)));
    const groups = stories.map((s) => ({ key: s.id, name: s.name, avatar: s.avatar, profileUrl: null, own: false, items: s.items }));
    v.open({
      groups, group: n, item: start, mode: "partner", addUrl: CREATE_STORY_URL, onClose: refresh,
      react: async (it: StoryItem, kind: string | null) => say(await storyAction(kind ? { action: "react", post: storyPostId(it), kind } : { action: "unreact", post: storyPostId(it) }).catch(() => "failed" as const)),
      reply: async (it: StoryItem, text: string) => say(await storyAction({ action: "reply", post: storyPostId(it), text }).catch(() => "failed" as const)),
      sentLabel: (name: string) => `Sent to ${name} in FLAME PH Messages`,
    });
  };
  const card = "relative block h-48 w-28 shrink-0 snap-start overflow-hidden rounded-xl border border-line sm:h-56 sm:w-32";
  return (
    <div className="container-x space-y-3 py-4" data-home="ecosystem-top">
      <section aria-label="What's your next move?" className="flex items-center gap-2.5 rounded-2xl border border-line bg-white px-3 py-3">
        <Link href="/account" aria-label="Your account" className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-ink text-brand-yellow"><User size={22} aria-hidden /></Link>
        <Link href="/start-a-business" className="flex min-h-12 min-w-0 flex-1 items-center rounded-full border border-line bg-sand px-3.5 text-base text-ink/80 hover:bg-brand-yellow-soft">
          <span className="truncate">What&apos;s your next move?</span>
        </Link>
        <a href={CREATE_STORY_URL} aria-label="Post a photo story on FLAME PH" className="grid h-12 w-12 shrink-0 place-items-center rounded-full text-success hover:bg-sand">
          <ImagePlus size={26} aria-hidden />
        </a>
      </section>

      <section aria-label="Stories from FLAME PH members" className="-mx-4 sm:mx-0">
        <ul className="flex snap-x scroll-px-4 gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:px-0">
          <li>
            <a href={CREATE_STORY_URL} className={`${card} bg-white`} data-story="create">
              <span className="grid h-[68%] place-items-center bg-gradient-to-br from-brand-yellow-soft to-cream">
                <span className="grid h-14 w-14 place-items-center rounded-full bg-ink text-brand-yellow"><User size={26} aria-hidden /></span>
              </span>
              <span aria-hidden className="absolute left-1/2 top-[68%] grid h-10 w-10 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-4 border-white bg-brand-red-deep text-white"><Plus size={20} /></span>
              <span className="absolute inset-x-0 bottom-2 text-center text-[13px] font-bold text-ink">Create story</span>
            </a>
          </li>
          {stories.map((s, n) => {
            const last = s.items[s.items.length - 1] ?? s;
            return (
            <li key={s.id}>
              <button type="button" onClick={() => show(n)} aria-label={`Story from ${s.name}${s.items.length > 1 ? ` (${s.items.length})` : ""}`} className={`${card} bg-black text-left`} data-story="member" data-seen={seen[s.id] ? "1" : undefined}>
                {last.picture
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={last.picture} alt="" loading="lazy" className="h-full w-full object-cover" />
                  : last.video && <video src={`${last.video}#t=0.5`} muted playsInline preload="metadata" aria-hidden className="h-full w-full object-cover" />}
                <span aria-hidden className="absolute inset-0 bg-gradient-to-b from-black/30 via-transparent to-black/70" />
                {s.items.length > 1 && <span aria-hidden className="absolute right-2 top-2 rounded-full bg-black/60 px-1.5 text-[11px] font-bold text-white">{s.items.length}</span>}
                <span aria-hidden className={`absolute left-2 top-2 grid h-9 w-9 place-items-center overflow-hidden rounded-full bg-brand-red-deep text-sm font-bold text-white ring-[3px] ${seen[s.id] ? "ring-white/70" : "ring-brand-yellow"}`}>
                  {s.avatar
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={s.avatar} alt="" className="h-full w-full object-cover" />
                    : s.name.charAt(0).toUpperCase()}
                </span>
                <span aria-hidden className="absolute inset-x-2 bottom-2 line-clamp-2 text-[13px] font-bold leading-tight text-white">{s.name}</span>
              </button>
            </li>
            );
          })}
          {stories.length === 0 && retrying && [0, 1, 2].map((k) => <li key={k} aria-hidden className="h-48 w-28 shrink-0 animate-pulse rounded-xl bg-sand sm:h-56 sm:w-32" />)}
          {stories.length === 0 && !retrying && (
            <li className="flex h-48 w-44 shrink-0 items-center rounded-xl border border-dashed border-line p-3 text-sm text-muted sm:h-56">Photo and video posts from FLAME PH members show here when they choose to share them. Be the first: tap Create story.</li>
          )}
        </ul>
      </section>

    </div>
  );
}
