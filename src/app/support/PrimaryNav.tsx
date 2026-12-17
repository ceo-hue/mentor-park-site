"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { placeOf } from "./hierarchy";
import { AccountLinks } from "@/components/member/AccountLinks";
import { navHref, services, worlds } from "./worlds";

/**
 * ON AIR (the plaza) and the four menu items of every header, plus the member buttons (login / sign up, or my workspace).
 * Hidden on phones, where the full-service menu lists the same items.
 */
export default function PrimaryNav({ dark = false, action = true, className = "" }: { dark?: boolean; action?: boolean; className?: string }) {
  const here = placeOf(usePathname())?.service;
  const onair = here === "onair";
  const tone = dark
    ? (on: boolean) => (on ? "text-white underline decoration-2 underline-offset-8" : "text-[#c9d7ec] hover:text-white")
    : (on: boolean) => (on ? "text-planet-ink underline decoration-2 underline-offset-8" : "text-mute hover:text-planet-ink");
  return (
    <nav aria-label="주 메뉴" className={`hidden items-center gap-5 text-[15px] font-semibold lg:flex ${className}`}>
      {/* ON AIR 광장: 지금 열린 행사와 멘토단이 모이는 입구 */}
      <Link href="/onair" aria-current={onair ? "page" : undefined}
        className={`inline-flex items-center gap-1.5 whitespace-nowrap font-bold tracking-wide transition-colors ${tone(onair)}`}>
        <span aria-hidden="true" className="size-2 animate-pulse rounded-full bg-[#ff5a6e] motion-reduce:animate-none" />ON AIR
      </Link>
      {services.map(id => (
        <Link key={id} href={navHref(id)} aria-current={here === id ? "page" : undefined}
          className={`whitespace-nowrap transition-colors ${tone(here === id)}`}>{worlds[id].name}</Link>
      ))}
      {action && <AccountLinks pillClass={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-bold transition hover:brightness-110 ${
          dark ? "bg-[#e9f3ff] text-[#0b1530]" : "bg-planet-ink text-white"}`} />}
    </nav>
  );
}
