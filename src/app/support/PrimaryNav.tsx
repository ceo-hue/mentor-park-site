"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { placeOf } from "./hierarchy";
import { AccountLinks } from "@/components/member/AccountLinks";
import { navHref, services, worlds } from "./worlds";

/**
 * The four menu items of every header, plus the member buttons (login / sign up, or my workspace).
 * Hidden on phones, where the full-service menu lists the same items.
 */
export default function PrimaryNav({ dark = false, action = true, className = "" }: { dark?: boolean; action?: boolean; className?: string }) {
  const here = placeOf(usePathname())?.service;
  const tone = dark
    ? (on: boolean) => (on ? "text-white underline decoration-2 underline-offset-8" : "text-[#c9d7ec] hover:text-white")
    : (on: boolean) => (on ? "text-planet-ink underline decoration-2 underline-offset-8" : "text-mute hover:text-planet-ink");
  return (
    <nav aria-label="주 메뉴" className={`hidden items-center gap-5 text-[15px] font-semibold lg:flex ${className}`}>
      {services.map(id => (
        <Link key={id} href={navHref(id)} aria-current={here === id ? "page" : undefined}
          className={`whitespace-nowrap transition-colors ${tone(here === id)}`}>{worlds[id].name}</Link>
      ))}
      {action && <AccountLinks linkClass={`whitespace-nowrap transition-colors ${tone(false)}`}
        pillClass={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-bold transition hover:brightness-110 ${
          dark ? "bg-[#e9f3ff] text-[#0b1530]" : "bg-planet-ink text-white"}`} />}
    </nav>
  );
}
