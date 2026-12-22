/**
 * Share and earn (FLAME PH, owner approved 22 Dec 2026). FLAME PH keeps the one points balance and every rule; this site
 * only shows FLAME PH's public list of live Manager's Pizza offers. Manager's Pizza orders have no refund or dispute
 * record, so offers here reward verified visits only. Points only, never peso values. "Coming soon" while FLAME PH has
 * it switched off or can't be reached.
 */
export const SHARE_OFFERS_API = "https://www.flameph.org/api/ecosystem/share-earn?site=managerspizza";
export const SHARE_PAGE = "https://www.flameph.org/account/rewards/share";

export type ShareOffer = { id: string; title: string; business: string; visitPoints: number; url: string };
export type ShareOffers = { on: boolean; offers: ShareOffer[] };

const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** Keeps only well-formed visit offers with flameph.org share links, at most 3. */
export function cleanShareOffers(raw: unknown): ShareOffers {
  const r = (raw ?? {}) as Record<string, unknown>;
  const offers: ShareOffer[] = [];
  for (const o of Array.isArray(r.offers) ? r.offers : []) {
    const x = (o ?? {}) as Record<string, unknown>;
    const url = typeof x.url === "string" && x.url.startsWith(`${SHARE_PAGE}/`) && !/[\s"'<>]/.test(x.url) ? x.url : null;
    const title = text(x.title, 80);
    const visitPoints = Number.isInteger(x.visitPoints) ? Math.max(0, Math.min(5, x.visitPoints as number)) : 0;
    if (!url || !title || visitPoints === 0) continue;
    offers.push({ id: text(x.id, 40), title, business: text(x.business, 120), visitPoints, url });
    if (offers.length >= 3) break;
  }
  return { on: r.on === true, offers };
}

/** Server-side read, cached 2 minutes. Never throws. */
export async function fetchShareOffers(): Promise<ShareOffers> {
  try {
    const r = await fetch(SHARE_OFFERS_API, { next: { revalidate: 120 }, signal: AbortSignal.timeout(2500) });
    return cleanShareOffers(r.ok ? await r.json() : null);
  } catch {
    return cleanShareOffers(null);
  }
}
