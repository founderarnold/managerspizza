"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Boxes,
  ChefHat,
  ClipboardList,
  Lock,
  Minus,
  Package,
  Pizza,
  Plus,
  ShoppingCart,
  Snowflake,
  Thermometer,
  Wheat,
  Zap,
} from "lucide-react";
import type { Product } from "@/lib/products";
import { PRICE_SHEETS, formatPeso } from "@/lib/catalog";
import { useShop } from "./ShopProvider";
import { useQuote } from "@/components/QuoteProvider";

export const CATEGORY_ICON = {
  "ready-to-cook": Pizza,
  "dough-crust": Wheat,
  "cheese-sauce-toppings": ChefHat,
  "boxes-packaging": Boxes,
  equipment: Package,
} as const;
const flavors = ["triple-cheese", "ham-cheese", "hawaiian", "beef-mushroom"];
const TILE = {
  "ready-to-cook": "from-brand-yellow to-[#ffcf5c]",
  "dough-crust": "from-[#f6e3c3] to-[#fff3dc]",
  "cheese-sauce-toppings": "from-[#ffe7b0] to-[#fff8ec]",
  "boxes-packaging": "from-[#e9dccb] to-[#f7f0e6]",
  equipment: "from-[#e6e6e6] to-[#f6f6f6]",
} as const;

export function ProductTile({
  product,
  size = "md",
}: {
  product: Pick<Product, "category" | "handling"> &
    Partial<Pick<Product, "sheet" | "variants" | "name">>;
  size?: "sm" | "md";
}) {
  const Icon = CATEGORY_ICON[product.category];
  const flavor =
    product.sheet === "classic-r2c-pizza"
      ? flavors.indexOf(product.variants?.[0]?.row ?? "")
      : -1;
  const tile = {
    "ready-to-cook": 0,
    "dough-crust": 1,
    "cheese-sauce-toppings": /sauce/i.test(product.name ?? "") ? 3 : 2,
    "boxes-packaging": 4,
    equipment: 5,
  }[product.category];
  if (size === "md")
    return (
      <div className="supply-art">
        {flavor >= 0 ? (
          <div
            className="supply-pizza"
            style={{
              backgroundPosition:
                (flavor % 2) * 100 + "% " + Math.floor(flavor / 2) * 100 + "%",
            }}
          />
        ) : (
          <div
            className="supply-category"
            style={{
              backgroundPosition:
                (tile % 3) * 50 + "% " + Math.floor(tile / 3) * 100 + "%",
            }}
          />
        )}
        <span>
          {product.handling === "frozen" ? (
            <Snowflake size={14} />
          ) : product.handling === "chilled" ? (
            <Thermometer size={14} />
          ) : (
            <Package size={14} />
          )}
          {product.handling}
        </span>
      </div>
    );
  return (
    <div
      className={`relative flex items-center justify-center rounded-xl bg-gradient-to-br ${TILE[product.category]} ${size === "sm" ? "h-14 w-14 shrink-0" : "h-24"}`}
    >
      <Icon
        size={size === "sm" ? 26 : 40}
        className="text-ink/80"
        aria-hidden
        strokeWidth={1.6}
      />
    </div>
  );
}

export function QtyStepper({
  value,
  onChange,
  label,
}: {
  value: number;
  onChange: (n: number) => void;
  label: string;
}) {
  return (
    <div className="flex h-11 items-center justify-between rounded-full border border-line bg-white">
      <button
        type="button"
        className="inline-flex h-11 w-11 items-center justify-center rounded-full active:bg-sand"
        aria-label={`Fewer ${label}`}
        onClick={() => onChange(Math.max(1, value - 1))}
      >
        <Minus size={16} />
      </button>
      <input
        aria-label={`Quantity of ${label}`}
        className="w-12 min-w-0 flex-1 bg-transparent text-center font-semibold tabular-nums focus:outline-none"
        inputMode="numeric"
        value={value}
        onChange={(e) =>
          onChange(
            Math.max(
              1,
              Math.floor(Number(e.target.value.replace(/\D/g, ""))) || 1,
            ),
          )
        }
        onFocus={(e) => e.currentTarget.select()}
      />
      <button
        type="button"
        className="inline-flex h-11 w-11 items-center justify-center rounded-full active:bg-sand"
        aria-label={`More ${label}`}
        onClick={() => onChange(value + 1)}
      >
        <Plus size={16} />
      </button>
    </div>
  );
}

export function ProductCard({ product }: { product: Product }) {
  const { me, priceOf, addToCart } = useShop();
  const { add: addToQuote } = useQuote();
  const router = useRouter();
  const [vi, setVi] = useState(0);
  const [qty, setQty] = useState(1);
  const v = product.variants[vi] ?? product.variants[0];
  const price = v ? priceOf(product.sheet, v.row, v.column) : null;
  const sheet = PRICE_SHEETS.find((s) => s.slug === product.sheet);
  const amounts = product.variants
    .map(
      (x) =>
        sheet?.rows.find((r) => r.key === x.row)?.prices[
          sheet.columns.findIndex((c) => c.key === x.column)
        ],
    )
    .filter((n): n is number => n != null);
  const range =
    amounts.length && Math.min(...amounts) < Math.max(...amounts)
      ? formatPeso(Math.min(...amounts)) +
        "–" +
        formatPeso(Math.max(...amounts))
      : null;
  const optionText = [v?.label, v?.sub].filter(Boolean).join(" · ");

  return (
    <article className="card supply-item flex min-w-0 flex-col p-3 sm:p-4">
      <ProductTile product={product} />
      <p className="mt-3 text-[11px] font-medium text-muted">
        {product.sheetName}
      </p>
      <h3 className="mt-0.5 font-display text-[17px] font-bold leading-tight sm:text-xl">
        {product.category === "ready-to-cook"
          ? product.name.replace(" " + product.sheetName, "")
          : product.name}
      </h3>

      <div className="mt-auto pt-3">
        {product.variants.length > 1 ? (
          <select
            aria-label={product.name + " options"}
            className="mb-3 h-11 w-full min-w-0 truncate rounded-xl border border-line bg-cream px-1 text-xs font-semibold sm:px-2 sm:text-sm"
            value={vi}
            onChange={(e) => setVi(Number(e.target.value))}
          >
            {product.variants.map((x, i) => (
              <option key={x.key} value={i}>
                {[x.label, x.sub].filter(Boolean).join(" · ")}
              </option>
            ))}
          </select>
        ) : (
          <p className="mb-2 text-xs text-muted">{optionText}</p>
        )}
        {product.rfq ? (
          <>
            <p className="text-sm font-semibold text-brand-red-deep">
              Request for Quotation
            </p>
            <p className="text-xs text-muted">
              Made to order. We reply with your price.
            </p>
          </>
        ) : me?.canOrder ? (
          <p className="flex items-baseline gap-1.5">
            <strong className="font-display text-2xl tabular-nums">
              {price != null ? formatPeso(price) : "Unavailable"}
            </strong>
            {price != null && (
              <span className="text-xs text-muted">{product.unit}</span>
            )}
          </p>
        ) : me === null ? (
          <div className="h-8 w-24 animate-pulse rounded bg-sand" aria-hidden />
        ) : me.signedIn ? (
          <p className="text-sm text-muted">
            {me.status === "suspended"
              ? "Account on hold"
              : "Complete your account to see prices"}
          </p>
        ) : (
          <Link
            href="/login?next=/shop"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-red-deep"
          >
            {range || (
              <>
                <Lock size={14} aria-hidden /> Sign in for pricing
              </>
            )}
          </Link>
        )}

        <div className="mt-3 grid gap-2">
          <QtyStepper value={qty} onChange={setQty} label={product.name} />
          {product.rfq ? (
            <button
              type="button"
              className="btn-dark !px-3"
              onClick={() =>
                addToQuote(
                  {
                    id: `${product.sheet}:${v.row}:${v.column}`,
                    sheet: product.sheet,
                    name: product.name,
                    option: optionText,
                    unitPrice: null,
                  },
                  qty,
                )
              }
            >
              <ClipboardList size={17} aria-hidden /> Request quote
            </button>
          ) : me?.canOrder ? (
            <div className="grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                className="btn-primary !px-1 text-sm"
                disabled={price == null}
                onClick={() =>
                  addToCart(
                    { sheet: product.sheet, row: v.row, column: v.column },
                    qty,
                    `${product.name} (${v.label})`,
                  )
                }
              >
                <ShoppingCart size={16} aria-hidden /> Add
              </button>
              <button
                type="button"
                className="btn-ghost !px-1 text-sm"
                disabled={price == null}
                onClick={() => {
                  addToCart(
                    { sheet: product.sheet, row: v.row, column: v.column },
                    qty,
                  );
                  router.push("/checkout");
                }}
              >
                <Zap size={16} aria-hidden /> Buy now
              </button>
            </div>
          ) : (
            <Link
              href={me?.signedIn ? "/account" : "/login?next=/shop"}
              className="btn-primary !px-3 text-sm"
            >
              {me?.signedIn ? "My account" : "Sign in to order"}
            </Link>
          )}
          {!product.rfq && (
            <button
              type="button"
              className="min-h-11 text-center text-xs font-semibold text-brand-red-deep underline-offset-2 hover:text-brand-red-deep hover:underline"
              onClick={() =>
                addToQuote(
                  {
                    id: `${product.sheet}:${v.row}:${v.column}`,
                    sheet: product.sheet,
                    name: product.name,
                    option: optionText,
                    unitPrice: null,
                  },
                  qty,
                )
              }
            >
              Request a quote
            </button>
          )}
        </div>
      </div>
      {!!product.terms?.length && (
        <details className="mt-1 text-xs text-muted">
          <summary className="flex min-h-11 cursor-pointer items-center justify-center rounded-xl border border-line font-semibold text-ink">
            Order terms
          </summary>
          <ul className="mt-2 list-disc space-y-2 pl-4">
            {product.terms.map((term) => (
              <li key={term}>{term}</li>
            ))}
          </ul>
        </details>
      )}
    </article>
  );
}
