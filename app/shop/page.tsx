import { CATEGORIES } from "@/lib/catalog";
import type { Metadata } from "next";
import { Catalog } from "@/components/shop/Catalog";

export const metadata: Metadata = {
  title: "Shop Pizza Supplies",
  description:
    "Order ready-to-cook pizzas, cheese, toppings, sauces and equipment online from Manager's Pizza. Request a quotation for dough, crusts, pizza boxes and other made-to-order items.",
  alternates: { canonical: "/shop" },
};

export default async function ShopPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; q?: string }>;
}) {
  const params = await searchParams;
  const category = CATEGORIES.find((c) => c.id === params.category)?.id ?? "all";
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  return (
    <div className="container-x pb-12 pt-6 md:pt-10">
      <p className="eyebrow">Shop supplies</p>
      <h1 className="mt-1 text-3xl font-extrabold md:text-4xl">Order pizza supplies</h1>
      <p className="mt-2 max-w-2xl text-graphite">
        Choose a size and quantity. Request a quote for custom or bulk orders, or pay by GCash, BDO, Maya or
        GoTyme.
      </p>
      <div className="mt-4">
        <Catalog key={JSON.stringify([category, query])} initialCategory={category} initialQuery={query} />
      </div>
    </div>
  );
}
