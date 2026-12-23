import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { getAllBranches } from "@/lib/branches-db";
import { chatSettings, teamDb, teamLevel, teamMembers } from "@/lib/team-inbox";
import { LEVEL_LABEL } from "@/lib/team-labels";
import { TeamSettingsForms } from "@/components/messages/TeamSettings";

export const metadata: Metadata = { title: "Quick replies and hours", robots: { index: false } };
export const dynamic = "force-dynamic";

/** Team inbox settings: owners for every branch (and "All branches"), managers for their own branch. */
export default async function TeamSettingsPage({ searchParams }: { searchParams: Promise<{ b?: string }> }) {
  const v = await requireStaff("/branch/team");
  const sp = await searchParams;
  const [branches, sb] = await Promise.all([getAllBranches(), teamDb()]);
  const back = (
    <Link href="/branch/messages" className="inline-flex min-h-12 items-center gap-1 text-sm font-medium text-muted hover:text-ink">
      <ChevronLeft size={16} aria-hidden /> Team inbox
    </Link>
  );
  if (!sb) return <div className="container-x py-8">{back}<p className="card mt-4 p-6">The Team inbox opens after a database update.</p></div>;
  const isOwner = teamLevel(v, null) === "owner";
  const choices = [
    ...(isOwner ? [{ slug: "all", city: "All branches" }] : []),
    ...branches.filter((b) => teamLevel(v, b.slug) === "owner" || teamLevel(v, b.slug) === "manager").map((b) => ({ slug: b.slug, city: b.city })),
  ];
  if (!choices.length) return <div className="container-x py-8">{back}<p className="card mt-4 p-6">Only owners and branch managers change quick replies and hours.</p></div>;
  const pick = choices.find((c) => c.slug === sp.b) ?? choices[0];
  const branch = pick.slug === "all" ? null : pick.slug;
  let q = sb.from("chat_quick_replies").select("id,branch_slug,shortcut,body").order("shortcut");
  q = branch ? q.eq("branch_slug", branch) : q.is("branch_slug", null);
  const [{ data: replies }, settings, members] = await Promise.all([q, chatSettings(sb, branch), teamMembers(sb, branch)]);

  return (
    <div className="container-x pb-16 pt-6 md:pt-10">
      {back}
      <h1 className="text-3xl font-extrabold">Quick replies and hours</h1>
      <p className="mt-1 text-muted">Settings for <b>{pick.city}</b>.{branch ? " A branch's own settings replace the ones for all branches." : " Branches without their own settings use these."}</p>
      {choices.length > 1 && (
        <nav aria-label="Branch" className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {choices.map((c) => (
            <Link key={c.slug} href={`/branch/team?b=${c.slug}`} aria-current={c.slug === pick.slug ? "page" : undefined}
              className={`inline-flex min-h-12 shrink-0 items-center rounded-full border px-4 text-sm font-semibold ${c.slug === pick.slug ? "border-ink bg-ink text-white" : "border-line bg-white"}`}>
              {c.city}
            </Link>
          ))}
        </nav>
      )}
      <TeamSettingsForms key={pick.slug} b={pick.slug} replies={replies ?? []} settings={settings} />
      <section className="card mt-6 p-4">
        <h2 className="text-lg font-bold">Team{branch ? ` for ${pick.city}` : " (owners)"}</h2>
        <ul className="mt-2 divide-y divide-line">
          {members.map((m) => (
            <li key={m.user_id} className="flex min-h-12 items-center justify-between gap-2">
              <span className="font-semibold">{m.first_name}{m.user_id === v.id ? " (you)" : ""}</span>
              <span className="chip">{LEVEL_LABEL[m.level]}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-sm text-muted">Owners add or remove staff in Admin › Staff roles: Branch OIC is a Manager, Branch staff is an Agent. Removing a role ends their access at once.</p>
      </section>
    </div>
  );
}
