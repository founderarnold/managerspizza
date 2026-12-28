"use client";
import { useState } from "react";
import Link from "next/link";
import { ArrowRight, PackagePlus, RotateCcw } from "lucide-react";
import { PRODUCTS, variantLabel } from "@/lib/products";
import { formatPeso } from "@/lib/catalog";
import { useShop } from "./ShopProvider";
import { useQuote } from "../QuoteProvider";

const choices = PRODUCTS.filter((p) => !p.rfq && p.variants.length);
export function QuickOrder({ returningOnly = false }: { returningOnly?: boolean }) {
  const { me, cartReady, cart, priceOf, addToCart } = useShop();
  const { add } = useQuote();
  const [product, setProduct] = useState(
    choices.find((p) => p.sheet === "round-dough-crust")?.id ?? choices[0]?.id,
  );
  const [variant, setVariant] = useState(0),
    [qty, setQty] = useState("1"),
    [note, setNote] = useState("");
  const p = choices.find((x) => x.id === product);
  if (!p || (returningOnly && !me?.canOrder)) return null;
  const v = p.variants[variant] ?? p.variants[0],
    value = Number(qty);
  const line = { sheet: p.sheet, row: v.row, column: v.column };
  const existing =
    cart.find((l) => l.sheet === p.sheet && l.row === v.row && l.column === v.column)?.qty ?? 0;
  const price = priceOf(p.sheet, v.row, v.column);
  const total = (me?.canOrder && price != null ? existing : 0) + value;
  const wrongBracket =
    (v.column.endsWith("-199") && total >= 200) || (v.column.endsWith("-200") && total < 200);
  const valid = Number.isInteger(value) && value > 0 && value <= 100000 && !wrongBracket;
  const available = me?.canOrder && price != null;
  return (
    <section className="mp-quick">
      <div>
        <p className="mp-tag">Quick order</p>
        <h2 className="text-3xl font-bold">Restock your kitchen</h2>
        <p className="my-3 text-sm">
          {me?.canOrder
            ? "Choose an item and add it at your account price."
            : "Choose supplies for a quote or sign in to order."}
        </p>
        <Link
          className="inline-flex min-h-11 items-center gap-2 font-semibold underline underline-offset-4"
          href="/orders"
        >
          <RotateCcw size={17} />
          Order again
        </Link>
      </div>
      <form
        className="min-w-0 rounded-2xl bg-white p-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!valid) return;
          if (available) {
            if (!cartReady || existing + value > 100000) return;
            addToCart(line, value, p.name);
            setNote("Added to cart.");
            setQty("1");
          } else {
            add(
              {
                id: p.sheet + ":" + v.row + ":" + v.column,
                sheet: p.sheet,
                name: p.name,
                option: variantLabel(v),
                unitPrice: null,
              },
              value,
            );
            setNote("Added to quote list.");
          }
        }}
      >
        <label className="label block">
          Product
          <select
            className="field"
            value={p.id}
            onChange={(e) => {
              setProduct(e.target.value);
              setVariant(0);
              setNote("");
              setQty("1");
            }}
          >
            {choices.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
        <div className="mt-3 grid grid-cols-[minmax(0,1fr)_78px] gap-3">
          <label className="label min-w-0">
            Option
            <select
              className="field"
              value={variant}
              onChange={(e) => {
                setVariant(+e.target.value);
                setNote("");
              }}
            >
              {p.variants.map((x, i) => (
                <option key={x.key} value={i}>
                  {variantLabel(x)}
                </option>
              ))}
            </select>
          </label>
          <label className="label">
            Qty
            <input
              type="number"
              min="1"
              required
              max="100000"
              inputMode="numeric"
              value={qty}
              onChange={(e) => {
                setQty(e.target.value);
                setNote("");
              }}
              className="field"
            />
          </label>
        </div>
        <p className="mt-3 text-sm text-muted">
          {variantLabel(v)} · {p.unit}
        </p>
        <p className="my-3 text-sm text-muted" aria-live="polite">
          {note}{" "}
          {wrongBracket
            ? "Select the option matching your total quantity, including items already in the cart."
            : available
              ? existing + value > 100000
                ? "Reduce the quantity to stay within 100,000 units."
                : (valid ? formatPeso(price * value) + " · " : "") + existing + " in cart"
              : me?.canOrder
                ? "Price unavailable. Ask the branch for a quote."
                : ""}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <button
            className="btn-dark"
            disabled={!valid || !me || (!!available && (!cartReady || existing + value > 100000))}
          >
            <PackagePlus size={17} />
            {!me ? "Loading…" : available ? "Add to cart" : "Add to quote"}
          </button>
          <Link
            href={available ? "/cart" : "/quote"}
            className="inline-flex min-h-11 items-center gap-1 text-sm font-bold text-brand-red-deep"
          >
            {available ? "View cart" : "View quote"} <ArrowRight size={16} />
          </Link>
        </div>
      </form>
    </section>
  );
}
