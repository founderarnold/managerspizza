/**
 * One FLAME PH points system on all four sites (owner, 21 Dec 2026). Same words as flameph.org's Rewards page,
 * NegosyoDepot's Me page and MarketplacePH. FLAME PH keeps the only balance; the link opens FLAME PH Rewards.
 * "Share and earn": live FLAME PH offers once FLAME PH switches it on (visits only here), "coming soon" until then.
 */
import { SHARE_PAGE, type ShareOffers } from "@/lib/share-earn";
const SITES = [
  ["FLAME PH", "https://www.flameph.org"],
  ["NegosyoDepot", "https://www.negosyodepot.com"],
  ["MarketplacePH", "https://www.marketplaceph.com"],
  ["Manager's Pizza", "https://www.managerspizza.com"],
] as const;
export const FLAME_REWARDS_URL = "https://www.flameph.org/account/rewards";
export const POINTS_TEXT =
  "Your FLAME PH reward points are the same points on FLAME PH, NegosyoDepot, MarketplacePH and Manager's Pizza. Earn them on any of these sites and use them anywhere in the ecosystem. Levels, by points earned: Bronze (start), Silver (50), Gold (100), Platinum (300), Diamond (750) and Black Diamond (1,500).";

/** Full card, for My account. */
export function EcosystemPoints({ share = null }: { share?: ShareOffers | null }) {
  return (
    <section className="card mt-10 p-6" aria-labelledby="eco-points-h" data-eco-points>
      <h2 id="eco-points-h" className="text-xl font-extrabold">One points balance for the whole FLAME PH ecosystem</h2>
      <p className="mt-2 text-muted">{POINTS_TEXT}</p>
      <ul className="mt-4 flex flex-wrap gap-2">
        {SITES.map(([name, href]) => (
          <li key={name}>
            <a href={href} rel="noopener" className="inline-flex min-h-11 items-center rounded-full border border-line px-4 text-sm font-semibold hover:border-brand-red">{name}</a>
          </li>
        ))}
      </ul>
      {share?.on ? (
        <div className="mt-4 text-sm" data-share-earn="live">
          <p><b>Share and earn.</b> I-share ang alok ng isang Manager&apos;s Pizza branch mula sa FLAME PH. May points ka kapag binuksan ng naka-sign in na FLAME PH member ang link mo. Points lang ito, hindi pera.</p>
          {share.offers.length > 0 && (
            <ul className="mt-3 grid gap-2 min-[600px]:grid-cols-2">
              {share.offers.map((o) => (
                <li key={o.id} className="min-w-0 break-words rounded-xl border border-line p-3">
                  <p className="font-bold">{o.title}</p>
                  {o.business && <p className="text-muted">{o.business}</p>}
                  <p className="font-bold tabular-nums text-brand-red-deep">+{o.visitPoints.toLocaleString("en-PH")} points bawat bisita</p>
                  <a href={o.url} rel="noopener" className="inline-flex min-h-11 items-center font-bold underline">I-share ito sa FLAME PH</a>
                </li>
              ))}
            </ul>
          )}
          <a href={SHARE_PAGE} rel="noopener" className="inline-flex min-h-11 items-center font-bold underline">Tingnan lahat ng alok</a>
        </div>
      ) : (
        <p className="mt-4 text-sm" data-share-earn>
          <b>Share and earn (coming soon).</b> Members on higher membership tiers will be able to offer points to FLAME PH members who share links to their products and services.
        </p>
      )}
      <a href={FLAME_REWARDS_URL} rel="noopener" className="mt-3 inline-flex min-h-11 items-center font-bold underline">See and use my points on FLAME PH</a>
    </section>
  );
}

/** One line for the footer on every page. */
export function EcosystemPointsLine() {
  return (
    <p className="border-t border-white/10 py-5 text-sm" data-eco-points-line>
      <b className="text-white">FLAME PH reward points:</b> one balance on FLAME PH, NegosyoDepot, MarketplacePH and Manager&apos;s Pizza. Use them anywhere in the FLAME PH ecosystem.{" "}
      <a href={FLAME_REWARDS_URL} rel="noopener" className="inline-flex min-h-11 items-center font-semibold text-white underline">See my points</a>
    </p>
  );
}
