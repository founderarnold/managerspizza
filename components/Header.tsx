"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Search,
  Truck,
  MapPin,
  ClipboardList,
  LogIn,
  Menu,
  MessageSquare,
  Phone,
  ShoppingCart,
  UserRound,
  X,
} from "lucide-react";
import { useShop } from "./shop/ShopProvider";
import { NAV, SITE } from "@/lib/site";
import { Logo } from "./Logo";
import { useQuote } from "./QuoteProvider";
import { useSignedIn } from "./useSignedIn";
import { useBranches } from "./BranchesProvider";

export function Header() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const { count } = useQuote();
  const signedIn = useSignedIn();
  const { cartCount, me } = useShop();
  const unread = me?.unread ?? 0;
  const branches = useBranches();
  const openBranches = branches.filter((b) => b.status !== "opening_soon").length;
  const account = signedIn
    ? { href: "/account", label: "My account", Icon: UserRound }
    : {
        href: `/login${pathname && pathname !== "/" && !pathname.startsWith("/login") ? `?next=${encodeURIComponent(pathname)}` : ""}`,
        label: "Sign in",
        Icon: LogIn,
      };

  useEffect(() => setOpen(false), [pathname]);
  const city = branches.find((b) => b.slug === me?.branch)?.city;
  const links = [
    { href: "/", label: "Home" },
    ...NAV.slice(0, 3),
    { href: "/tools", label: "Business tools" },
    ...NAV.slice(3),
  ];
  return (
    <header className="mp-header">
      <div className="mp-utility">
        <div className="container-x flex items-center justify-between gap-2">
          <Link href="/branches">
            <MapPin size={15} aria-hidden />
            {city ?? "Find a branch"}
            <span className="hidden sm:inline"> · {openBranches} open</span>
          </Link>
          <a href={"tel:" + SITE.phoneLinks[0]} className="ml-auto max-md:!hidden">
            <Phone size={14} aria-hidden />
            {SITE.phones.join(" / ")}
          </a>
          <Link href="/track">
            <Truck size={16} aria-hidden /> Track order
          </Link>
        </div>
      </div>
      <div className="mp-mast container-x">
        <Logo priority className="h-auto w-[116px] min-[390px]:w-[132px] sm:w-[152px]" />
        {pathname !== "/shop" && (
          <form role="search" className={pathname === "/" ? "mp-search max-lg:!hidden" : "mp-search"} action="/shop">
            <input
              name="q"
              type="search"
              maxLength={100}
              aria-label="Search supplies"
              placeholder="Search pizza, cheese, boxes…"
            />
            <button aria-label="Search" type="submit">
              <Search size={20} />
            </button>
          </form>
        )}
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <Link
            href={account.href}
            aria-label={account.label}
            className={`inline-flex h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-line bg-white px-3 text-[15px] font-semibold text-ink transition hover:border-ink/40 sm:px-4 max-sm:!px-2 ${
              pathname.startsWith("/account") || pathname.startsWith("/login") ? "border-ink/40 bg-sand" : ""
            }`}
          >
            <account.Icon size={18} aria-hidden />
            <span className="hidden min-[370px]:inline min-[1140px]:hidden">{account.label}</span>
            <span className="hidden min-[1140px]:inline">{account.label}</span>
          </Link>
          {signedIn && (
            <Link
              href="/messages"
              aria-label={`Messages${unread ? `, ${unread} unread` : ""}`}
              className="relative hidden h-11 w-11 shrink-0 items-center justify-center rounded-full border border-line bg-white hover:border-ink/40 md:inline-flex"
            >
              <MessageSquare size={18} aria-hidden />
              {unread > 0 && (
                <span className="absolute -right-1 -top-1 min-w-[18px] rounded-full bg-brand-red-deep px-1 text-center text-[10px] font-bold leading-[18px] text-white">
                  {unread}
                </span>
              )}
            </Link>
          )}
          <Link
            href="/cart"
            aria-label={`Cart, ${cartCount} items`}
            className="relative hidden h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-brand-yellow px-4 font-semibold text-ink hover:brightness-95 md:inline-flex"
          >
            <ShoppingCart size={18} aria-hidden />
            <span className="hidden xl:inline">Cart</span>
            {cartCount > 0 && (
              <span className="rounded-full bg-brand-yellow px-1.5 text-xs font-bold text-ink">
                {cartCount}
              </span>
            )}
          </Link>
          <Link href="/quote" className="btn-primary !px-3" aria-label={`Quote list, ${count} items`}>
            <ClipboardList size={18} aria-hidden />
            <span className="hidden sm:inline">Quote</span>
            {count > 0 && (
              <span className="rounded-full bg-white px-1.5 text-xs font-bold text-brand-red-deep">
                {count}
              </span>
            )}
          </Link>
          <button
            type="button"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-line lg:hidden"
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen((o) => !o)}
          >
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>
      <nav aria-label="Main" className="mp-nav container-x">
        {links.map((n) => (
          <Link
            key={n.href}
            href={n.href}
            aria-current={pathname === n.href || pathname.startsWith(n.href + "/") ? "page" : undefined}
          >
            {n.label}
          </Link>
        ))}
        <Link href="/orders" className="ml-auto">
          My orders
        </Link>
      </nav>
      {open && (
        <nav
          onClick={() => setOpen(false)}
          id="mobile-nav"
          aria-label="Mobile"
          className="border-t border-line bg-white lg:hidden"
        >
          <ul className="container-x grid gap-1 py-3">
            {links
              .concat([
                { href: "/orders", label: "My orders" },
                { href: "/messages", label: "Messages" },
                { href: "/packages/finder", label: "Find a package" },
              ])
              .map((n) => (
                <li key={n.href}>
                  <Link
                    href={n.href}
                    className="block rounded-xl px-3 py-3 text-base font-medium hover:bg-sand"
                  >
                    {n.label}
                  </Link>
                </li>
              ))}
            <li>
              <Link
                href={account.href}
                className="flex items-center gap-2 rounded-xl px-3 py-3 text-base font-semibold text-brand-red-deep hover:bg-sand"
              >
                <account.Icon size={18} aria-hidden /> {account.label}
              </Link>
            </li>
          </ul>
        </nav>
      )}
    </header>
  );
}
