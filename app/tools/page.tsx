import {QuickOrder} from "@/components/shop/QuickOrder";
import Link from "next/link";
import Restock from "./Restock";
export const metadata = { title: "Business tools and replenishment" };
export default function Tools() {
  return (
    <div className="container-x py-8">
      <p className="eyebrow">Business tools</p>
      <h1 className="mt-2 text-4xl font-bold">Plan your next order</h1>
      <p className="my-4">Use a current stock count and check how many pieces your supplier sells per pack.</p>
      <QuickOrder />
      <h2 className="mb-4 mt-7 text-2xl font-bold">Calculate how much to buy</h2>
      <Restock />
      <nav className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[
          ["FLAME POS", "https://www.flameph.org/pos"],
          ["Business calculators", "https://www.flameph.org/business-calculators"],
          ["Package finder", "/packages/finder"],
          ["Training and resources", "/resources"],
          ["Message your branch", "/messages/new"],
          ["My orders", "/orders"],
          ["My account", "/account"],
        ].map(([label, url]) => (
          <Link key={url} className="card p-5 font-semibold hover:underline" href={url}>
            {label} →
          </Link>
        ))}
      </nav>
    </div>
  );
}
