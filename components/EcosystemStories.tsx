"use client";

import { ImagePlus, Plus, User } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { CREATE_STORY_URL, type SharedStory } from "@/lib/ecosystem-stories";

/**
 * Home top like flameph.org's (owner, 20 Dec 2026): "What's your next move?" with a photo button, then Stories:
 * Create story first, then FLAME PH posts their authors chose to also show on ManagersPizza.com. Tapping a story
 * opens a viewer with the caption and a link to the post on FLAME PH.
 */
export function EcosystemStories({ stories }: { stories: SharedStory[] }) {
  const [open, setOpen] = useState<SharedStory | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const from = useRef<HTMLButtonElement | null>(null);
  const show = (s: SharedStory, b: HTMLButtonElement) => { from.current = b; setOpen(s); requestAnimationFrame(() => dialog.current?.showModal()); };
  const card = "relative block h-48 w-28 shrink-0 snap-start overflow-hidden rounded-xl border border-line sm:h-56 sm:w-32";
  return (
    <div className="container-x space-y-3 py-4" data-home="ecosystem-top">
      <section aria-label="What's your next move?" className="flex items-center gap-2.5 rounded-2xl border border-line bg-white px-3 py-3">
        <Link href="/account" aria-label="Your account" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-ink text-brand-yellow"><User size={22} aria-hidden /></Link>
        <Link href="/start-a-business" className="flex min-h-11 min-w-0 flex-1 items-center rounded-full border border-line bg-sand px-3.5 text-sm text-ink/80 hover:bg-brand-yellow-soft">
          <span className="truncate">What&apos;s your next move?</span>
        </Link>
        <a href={CREATE_STORY_URL} aria-label="Post a photo story on FLAME PH" className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-success hover:bg-sand">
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
          {stories.map((s) => (
            <li key={s.id}>
              <button type="button" onClick={(e) => show(s, e.currentTarget)} aria-label={`Story from ${s.name}`} className={`${card} bg-black text-left`} data-story="member">
                {s.picture
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={s.picture} alt="" loading="lazy" className="h-full w-full object-cover" />
                  : s.video && <video src={`${s.video}#t=0.5`} muted playsInline preload="metadata" aria-hidden className="h-full w-full object-cover" />}
                <span aria-hidden className="absolute inset-0 bg-gradient-to-b from-black/30 via-transparent to-black/70" />
                <span aria-hidden className="absolute left-2 top-2 grid h-9 w-9 place-items-center overflow-hidden rounded-full bg-brand-red-deep text-sm font-bold text-white ring-[3px] ring-brand-yellow">
                  {s.avatar
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={s.avatar} alt="" className="h-full w-full object-cover" />
                    : s.name.charAt(0).toUpperCase()}
                </span>
                <span aria-hidden className="absolute inset-x-2 bottom-2 line-clamp-2 text-[13px] font-bold leading-tight text-white">{s.name}</span>
              </button>
            </li>
          ))}
          {stories.length === 0 && (
            <li className="flex h-48 w-44 shrink-0 items-center rounded-xl border border-dashed border-line p-3 text-sm text-muted sm:h-56">Photo and video posts from FLAME PH members show here when they choose to share them. Be the first: tap Create story.</li>
          )}
        </ul>
      </section>

      <dialog ref={dialog} aria-labelledby="story-who" onClose={() => { setOpen(null); from.current?.focus(); }}
        onClick={(e) => { if (e.target === e.currentTarget) dialog.current?.close(); }}
        className="m-auto max-h-[calc(100dvh-24px)] w-[min(440px,calc(100vw-24px))] overflow-auto rounded-2xl bg-white p-0 text-ink backdrop:bg-black/75">
        {open && (
          <>
            <div className="bg-black">
              {open.picture
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={open.picture} alt={open.caption ? `Photo: ${open.caption}` : `Photo from ${open.name}`} className="max-h-[60dvh] w-full object-contain" />
                : open.video && <video src={open.video} controls playsInline preload="metadata" className="max-h-[60dvh] w-full" />}
            </div>
            <div className="p-4">
              <p id="story-who" className="font-extrabold">{open.name}</p>
              {open.caption && <p className="mt-1 text-[15px]">{open.caption}</p>}
              <p className="mt-1.5 text-xs text-muted">Shared from FLAME PH by the member.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <a href={open.url} rel="noopener" className="inline-flex min-h-11 items-center rounded-full bg-ink px-5 font-bold text-white">See the post on FLAME PH</a>
                <button type="button" onClick={() => dialog.current?.close()} className="inline-flex min-h-11 items-center rounded-full border border-line px-5 font-bold">Close</button>
              </div>
            </div>
          </>
        )}
      </dialog>
    </div>
  );
}
