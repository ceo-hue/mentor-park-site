"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { placeOf } from "./hierarchy";
import { AccountLinks } from "@/components/member/AccountLinks";

/**
 * 모든 머리 메뉴: ON AIR(광장)와 로그인 둘만. 로그인하면 로그인 자리가 '창업자 공간'(나의 우주)이 된다.
 * 서비스 목록은 광장과 창업자 공간 안에서 찾는다.
 */
export default function PrimaryNav({ dark = false, action = true, role = false, className = "" }: { dark?: boolean; action?: boolean; role?: boolean; className?: string }) {
  const onair = placeOf(usePathname())?.service === "onair";
  const tone = dark
    ? (on: boolean) => (on ? "text-white underline decoration-2 underline-offset-8" : "text-[#c9d7ec] hover:text-white")
    : (on: boolean) => (on ? "text-planet-ink underline decoration-2 underline-offset-8" : "text-mute hover:text-planet-ink");
  return (
    <nav aria-label="주 메뉴" className={`flex items-center gap-4 text-[15px] font-semibold sm:gap-5 ${className}`}>
      {/* ON AIR 광장: 지금 열린 행사와 멘토단이 모이는 입구 */}
      <Link href="/onair" aria-current={onair ? "page" : undefined}
        className={`inline-flex items-center gap-1.5 whitespace-nowrap font-bold tracking-wide transition-colors ${tone(onair)}`}>
        <span aria-hidden="true" className="size-2 animate-pulse rounded-full bg-[#ff5a6e] motion-reduce:animate-none" />ON AIR
      </Link>
      {action && <AccountLinks space role={role} pillClass={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-bold transition hover:brightness-110 ${
          dark ? "bg-[#e9f3ff] text-[#0b1530]" : "bg-planet-ink text-white"}`} />}
    </nav>
  );
}
