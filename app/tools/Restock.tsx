"use client";
import { useShop } from "@/components/shop/ShopProvider";
import { PRODUCTS, variantLabel } from "@/lib/products";
import { useState } from "react";
import Link from "next/link";

const products = PRODUCTS.filter((p) => !p.rfq && p.variants.length);
export default function Restock() {
  const { cart, cartReady, addToCart } = useShop();
  const [id, set] = useState(0),
    [size, select] = useState(0),
    [values, edit] = useState(["", "", ""]);
  const p = products[id],
    v = p.variants[size],
    [target, stock, pack] = values.map(Number);
  const valid = values.every((x) => x !== "" && Number.isInteger(+x) && +x >= 0 && +x <= 100000) && pack > 0;
  const needed = valid ? Math.max(0, Math.ceil((target - stock) / pack)) : 0;
  const existing = cart.find((l) => l.sheet === p.sheet && l.row === v.row && l.column === v.column)?.qty ?? 0;
  return (
    <section className="card grid gap-5 p-5 md:grid-cols-2">
      <div className="grid min-w-0 gap-4">
        <label className="label min-w-0">
          Item
          <select
            className="field w-full"
            value={id}
            onChange={(e) => {
              set(+e.target.value);
              select(0);
              edit(["", "", ""]);
            }}
          >
            {products.map((x, i) => (
              <option key={x.id} value={i}>
                {x.sheetName} · {x.name}
              </option>
            ))}
          </select>
        </label>
        <label className="label">
          Variant
          <select
            className="field"
            value={size}
            onChange={(e) => {
              select(+e.target.value);
              edit(["", "", ""]);
            }}
          >
            {p.variants.map((x, i) => (
              <option key={x.key} value={i}>
                {variantLabel(x)}
              </option>
            ))}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          {["Target pieces", "Usable pieces", "Pieces per selling unit"].map((x, i) => (
            <label key={x} className={i === 2 ? "label col-span-2" : "label"}>
              {x}
              <input
                className="field"
                type="number"
                min={i === 2 ? 1 : 0}
                max={100000}
                value={values[i]}
                onChange={(e) => edit(values.map((a, j) => (i === j ? e.target.value : a)))}
              />
            </label>
          ))}
        </div>
      </div>
      <div className="rounded-2xl bg-cream p-5">
        <p className="eyebrow">Replenishment</p>
        <h2 aria-live="polite" className="my-4 text-2xl font-bold">
          {valid ? needed + " selling units needed" : "Enter whole counts and a positive pack size"}
        </h2>
        <p>
          {p.name} · {variantLabel(v)}
        </p>
        <p className="my-4">{existing} already in cart. Confirm quantities and pricing before checkout.</p>
        <button
          disabled={!cartReady || needed <= existing}
          className="btn-primary disabled:opacity-50"
          onClick={() => addToCart({ sheet: p.sheet, row: v.row, column: v.column }, needed - existing, p.name)}
        >
          Add {Math.max(0, needed - existing)} to cart
        </button>
        <Link className="btn-ghost ml-2" href="/cart">
          View cart
        </Link>
      </div>
    </section>
  );
}
