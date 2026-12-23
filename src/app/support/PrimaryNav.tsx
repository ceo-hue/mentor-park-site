"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { placeOf } from "./hierarchy";
import { AccountLinks } from "@/components/member/AccountLinks";

/**
 * 밝은 화면의 머리 메뉴: ON AIR(광장)와 MY 둘만 (우주 화면은 같은 모양의 SiteNav). MY는 로그인 전에는 로그인 화면, 로그인하면 MY 메뉴.
 * 서비스 목록은 광장과 창업자 공간 안에서 찾는다.
 */
export default function PrimaryNav() {
  const onair = placeOf(usePathname())?.service === "onair";
  return (
    <nav aria-label="주 메뉴" className="flex items-center gap-0.5 rounded-full bg-white p-1 text-[13px] font-bold text-[#112249] shadow-[inset_0_0_0_1px_#11224921,0_6px_20px_#1122490f] md:p-1.5 md:text-sm">
      {/* ON AIR 광장: 지금 열린 행사와 멘토단이 모이는 입구 */}
      <Link href="/onair" aria-current={onair ? "page" : undefined}
        className="inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-full px-3 transition-colors hover:bg-[#f0f4fc] md:h-10 md:px-4">
        <span aria-hidden="true" className="size-2 animate-pulse rounded-full bg-[#ff5a6e] motion-reduce:animate-none" />ON AIR
      </Link>
      <AccountLinks pillClass="h-9 whitespace-nowrap rounded-full bg-[#e8eefb] px-3 transition-colors hover:bg-[#dbe5f9] md:h-10 md:px-4" />
    </nav>
  );
}
