import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ClipboardList, PackagePlus, Store, Truck } from "lucide-react";
import { QuickOrder } from "./QuickOrder";

const actions = [
  [Store, "Packages", "Find your setup", "/packages/finder"],
  [PackagePlus, "Restock", "Plan quantities", "/tools"],
  [ClipboardList, "Get a quote", "For bulk orders", "/quote"],
  [Truck, "Track order", "Check progress", "/track"],
] as const;

const groups = [
  ["Ready-to-cook", "category=ready-to-cook"],
  ["Dough & crusts", "category=dough-crust"],
  ["Cheese", "category=cheese-sauce-toppings&q=cheese"],
  ["Sauces", "category=cheese-sauce-toppings&q=sauce"],
  ["Pizza boxes", "category=boxes-packaging"],
  ["Equipment", "category=equipment"],
] as const;

export function Cover({ starter = false }: { starter?: boolean }) {
  return (
    <section className={"mp-cover" + (starter ? " mp-start" : "")}>
      <Image
        src={starter ? "/brand/owners.webp" : "/brand/pizza.webp"}
        alt=""
        fill
        priority
        sizes="(max-width: 1280px) 100vw, 1216px"
        className="object-cover"
      />
      <div className="mp-copy">
        <p className="mp-tag">{starter ? "Negosyo starter guide" : "Pizza supplies & packages"}</p>
        <h1>
          {starter ? (
            <>
              Your first pizza sale <em>starts here.</em>
            </>
          ) : (
            <>
              Everything for <em>your pizza business.</em>
            </>
          )}
        </h1>
        <p className="mp-desc">
          {starter
            ? "Choose a setup for your budget, from equipment to your first batch of supplies."
            : "From dough to delivery boxes, get supplies and starter packages from a branch near you."}
        </p>
        <div className="mp-buttons">
          <Link href={starter ? "/packages/finder" : "/shop"}>
            {starter ? "Find a package" : "Shop supplies"}
            <ArrowRight size={18} aria-hidden />
          </Link>
          <Link href={starter ? "#consultation" : "/start-a-business"}>
            {starter ? "Talk to us" : "Start a business"}
          </Link>
        </div>
      </div>
    </section>
  );
}
export function Storefront() {
  return (
    <div className="container-x pt-3 md:pt-5">
      <Cover />
      <nav className="mp-shortcuts" aria-label="Quick actions">
        {actions.map(([Icon, label, hint, url]) => (
          <Link key={url} href={url}>
            <span>
              <Icon size={21} aria-hidden />
            </span>
            <div>
              {label}
              <small>{hint}</small>
            </div>
          </Link>
        ))}
      </nav>
      <QuickOrder returningOnly />
      <section className="mp-categories">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[clamp(1.45rem,3vw,2.1rem)] font-bold">Shop by category</h2>
          <Link
            className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-brand-red-deep"
            href="/shop"
          >
            View all <ArrowRight aria-hidden size={16} />
          </Link>
        </div>
        <div className="grid grid-cols-3 gap-2 pt-3 sm:gap-4 lg:grid-cols-6">
          {groups.map(([label, q], i) => (
            <Link href={"/shop?" + q} key={q}>
              <span
                aria-hidden
                style={{ backgroundPosition: (i % 3) * 50 + "% " + Math.floor(i / 3) * 100 + "%" }}
              />
              {label}
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
