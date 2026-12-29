"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, LayoutGrid, BadgeCheck, Search, X } from "lucide-react";
import { CATEGORIES, type CategoryId } from "@/lib/catalog";
import { PRODUCTS, type Product } from "@/lib/products";
import { CATEGORY_ICON, ProductCard } from "./ProductCard";
import { useShop } from "./ShopProvider";

/** Who sees which price, shown above the product grid. */
export function PriceBanner() {
  const { me } = useShop();
  if (me === null)
    return (
      <div className="h-12 animate-pulse rounded-2xl bg-sand" aria-hidden />
    );
  if (me.canOrder)
    return (
      <p className="flex items-center gap-2 text-xs text-success sm:text-sm">
        <BadgeCheck size={18} aria-hidden />{" "}
        <span>
          <strong>{me.tierName} prices</strong> · Buyer pays shipping · Free
          branch pickup
        </span>
      </p>
    );
  if (me.signedIn)
    return (
      <p className="rounded-2xl bg-brand-yellow-soft/60 px-4 py-3 text-sm">
        Your account is on hold or not complete yet. Open My account to finish
        it, or message us.
      </p>
    );
  return (
    <p className="text-xs leading-relaxed sm:text-sm">
      Request a quote below.{" "}
      <Link
        href="/login?next=/shop"
        className="font-semibold text-brand-red-deep underline"
      >
        Sign in
      </Link>{" "}
      or{" "}
      <Link
        href="/register"
        className="font-semibold text-brand-red-deep underline"
      >
        create an account
      </Link>{" "}
      to see your price and order.
    </p>
  );
}

export function Catalog({
  initialCategory,
  initialQuery = "",
  home = false,
}: {
  home?: boolean;
  initialQuery?: string;
  initialCategory?: CategoryId | "all";
}) {
  const [limit, setLimit] = useState(8);
  const [cat, setCat] = useState<CategoryId | "all">(initialCategory ?? "all");
  const [q, setQ] = useState(initialQuery);
  const list = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return PRODUCTS.filter((p) => {
      if (cat !== "all" && p.category !== cat) return false;
      const label = p.name.toLowerCase();
      const sheet =
        p.sheet === "pizza-cheese-sauces" ? "pizza" : p.sheetName.toLowerCase();
      const aliases = /mozzarella|quickmelt|cheese/.test(label)
        ? "cheese keso"
        : p.category === "boxes-packaging"
          ? "kahon"
          : "";
      return words.every((w) =>
        (
          label +
          " " +
          sheet +
          " " +
          aliases +
          " " +
          p.variants
            .map((v) => v.label)
            .join(" ")
            .toLowerCase()
        ).includes(w),
      );
    });
  }, [cat, q]);

  return (
    <div>
      <div className="sticky top-0 z-30 -mx-4 border-b border-line bg-cream/95 px-4 pb-3 pt-3 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {home && (
            <h2 className="text-[clamp(27px,3.1vw,42px)] font-bold leading-tight">
              Shop supplies
            </h2>
          )}
          {home && (
            <Link
              href="/cart"
              className="inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-brand-red-deep md:hidden"
            >
              View cart <ArrowRight size={14} aria-hidden />
            </Link>
          )}
          <label
            className={
              home ? "relative block w-full md:w-1/2" : "relative block w-full"
            }
          >
            <span className="sr-only">Search products</span>
            <Search
              size={18}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
              aria-hidden
            />
            <input
              type="search"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setLimit(8);
              }}
              placeholder="Search pizza, cheese, boxes…"
              className="h-11 w-full rounded-xl border border-line bg-white pl-10 pr-10 text-base focus:border-ink focus:outline-none"
            />
            {q && (
              <button
                type="button"
                onClick={() => setQ("")}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full hover:bg-sand"
              >
                <X size={16} />
              </button>
            )}
          </label>
        </div>
        <nav
          aria-label="Categories"
          className="mt-3 flex gap-2 overflow-x-auto"
        >
          {[{ id: "all" as const, name: "All supplies" }, ...CATEGORIES].map(
            (c) => {
              const Icon = c.id === "all" ? LayoutGrid : CATEGORY_ICON[c.id];
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setCat(c.id);
                    setQ("");
                    setLimit(8);
                  }}
                  aria-pressed={cat === c.id}
                  className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-3 py-2 text-sm font-semibold ${cat === c.id ? "border-ink bg-ink text-white" : "border-line bg-white hover:border-ink/40"}`}
                >
                  <Icon size={17} aria-hidden /> {c.name}
                </button>
              );
            },
          )}
        </nav>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <PriceBanner />
        <Link
          className={`min-h-11 items-center gap-1 font-semibold text-brand-red-deep ${home ? "hidden md:inline-flex" : "inline-flex"}`}
          href="/cart"
        >
          View my cart <ArrowRight size={16} aria-hidden />
        </Link>
      </div>
      {list.length === 0 ? (
        <p className="card mt-6 p-8 text-center text-muted">
          No products match &quot;{q}&quot;.{" "}
          <button
            className="btn-ghost"
            onClick={() => {
              setCat("all");
              setQ("");
            }}
          >
            Show all items
          </button>
        </p>
      ) : (
        <>
          <ProductGrid products={home ? list.slice(0, limit) : list} />
          {home && limit < list.length && (
            <button
              type="button"
              className="btn-ghost mx-auto mt-5 flex!"
              onClick={() => setLimit((n) => n + 12)}
            >
              Show more supplies ({list.length - limit})
            </button>
          )}
          <p className="mt-3 text-xs text-muted">
            Images illustrate flavors and categories. Check order terms for
            volume pricing.
          </p>
        </>
      )}
    </div>
  );
}

export function ProductGrid({ products }: { products: Product[] }) {
  return (
    <div className="mt-3 grid grid-cols-2 gap-2.5 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
      {products.map((p) => (
        <ProductCard key={p.id} product={p} />
      ))}
    </div>
  );
}
