import Link from "next/link";
import Submit from "./Submit";
import { redirect } from "next/navigation";
import { requireViewer } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase-server";
export const metadata = { title: "Track an order", robots: { index: false } };
async function lookup(form: FormData) {
  "use server";
  const ref = String(form.get("ref") || "")
    .trim()
    .toUpperCase();
  if (!/^MP-[A-Z0-9-]{4,36}$/.test(ref)) redirect("/track?error=1");
  const viewer = await requireViewer("/orders/" + ref);
  const { data, error } = await supabaseAdmin()!
    .from("orders")
    .select("reference")
    .eq("user_id", viewer.id)
    .eq("reference", ref)
    .maybeSingle();
  redirect(error ? "/track?error=2" : data ? "/orders/" + ref : "/track?error=1");
}
export default async function Page({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <section className="container-x py-10">
      <form action={lookup} className="card mx-auto grid max-w-xl gap-5 p-6">
        <p className="eyebrow">Order updates</p>
        <h1 className="text-4xl font-bold">Track your order</h1>
        <p>
          Use the reference on your confirmation. Sign in with the account that placed the order to see the
          timeline.
        </p>
        <label className="label">
          Order reference
          <input className="field" name="ref" placeholder="MP-O…" required maxLength={40} />
        </label>
        {error && (
          <p role="alert">
            {error === "2"
              ? "Tracking is unavailable. Please try again."
              : "Check the reference and account, or open My orders."}
          </p>
        )}
        <Submit label="View order" />
        <Link href="/orders" className="btn-ghost">
          My orders
        </Link>
        <Link href="/messages/new" className="underline">
          Get help with an order
        </Link>
      </form>
    </section>
  );
}
