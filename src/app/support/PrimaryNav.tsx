"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AccountLinks } from "@/components/member/AccountLinks";
import { destinations } from "@/app/onair/destinations";
import { Icon } from "@/app/onair/Icon";
import dock from "./primaryNav.module.css";

/**
 * 광장 밖 밝은 화면(멘토 소개 · 신청 · 기업 화면)의 메뉴. 광장과 같은 이름, 같은 순서로 바로 옮겨 간다.
 * 휴대폰에서는 광장처럼 메뉴가 아래에 붙고 MY만 위에 남는다.
 */
const useHere = () => usePathname().startsWith("/mentoring/mentors") ? "mentor" : undefined;

export default function PrimaryNav() {
  const here = useHere();
  const item = "inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-full px-3 transition-colors hover:bg-[#f0f4fc] aria-[current]:bg-[#e8eefb] lg:px-4";
  return (
    <nav aria-label="주 메뉴" className={`flex items-center gap-0.5 rounded-full bg-white p-[3px] text-[13px] font-bold text-[#112249] shadow-[inset_0_0_0_1px_#11224921,0_6px_20px_#1122490f] md:p-1.5 md:text-sm`}>
      {destinations.map(d => <Link key={d.tab} href={"/?tab=" + d.tab} prefetch={false} aria-current={here === d.tab ? "true" : undefined} className={`${item} max-md:hidden`}>{d.short}</Link>)}
      <AccountLinks pillClass="h-10 whitespace-nowrap rounded-full bg-[#e8eefb] px-3 transition-colors hover:bg-[#dbe5f9] md:px-4" />
    </nav>
  );
}

/** 휴대폰 아래 메뉴. 머리 띠 안에 두면 띠에 갇혀 아래에 붙지 않으므로 따로 둔다 */
export function PrimaryDock() {
  const here = useHere();
  return (
    <nav aria-label="광장 메뉴" className={dock.dock}>
      {destinations.map(d => <Link key={d.tab} href={"/?tab=" + d.tab} prefetch={false} aria-current={here === d.tab ? "true" : undefined}><Icon name={d.icon} />{d.short}</Link>)}
    </nav>
  );
}
