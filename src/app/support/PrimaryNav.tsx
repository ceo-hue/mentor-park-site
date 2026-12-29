"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AccountLinks } from "@/components/member/AccountLinks";
import { destinations } from "@/app/onair/destinations";
import { Icon } from "@/app/onair/Icon";
import dock from "./primaryNav.module.css";

/**
 * 광장 밖 밝은 화면(멘토 소개 · 신청 · 멘토 관리 · 사이트 관리)의 메뉴. 광장과 같은 이름, 같은 순서로 바로 옮겨 간다.
 * 휴대폰에서는 광장처럼 아래에 붙는다. 관리 화면만 아래에 저장 단추가 있어 위에 ON AIR · MY로 둔다.
 */
function usePlace() {
  const path = usePathname();
  return { work: /^\/mentoring\/(admin|site)(\/|$)/.test(path), here: path.startsWith("/mentoring/mentors") ? "mentor" : undefined };
}

export default function PrimaryNav() {
  const { work, here } = usePlace();
  const item = "inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-full px-3 transition-colors hover:bg-[#f0f4fc] aria-[current]:bg-[#e8eefb] lg:px-4";
  return (
    <nav aria-label="주 메뉴" className={`${work ? "flex" : "hidden md:flex"} items-center gap-0.5 rounded-full bg-white p-[3px] text-[13px] font-bold text-[#112249] shadow-[inset_0_0_0_1px_#11224921,0_6px_20px_#1122490f] md:p-1.5 md:text-sm`}>
      <Link href="/" className={`${item} md:hidden`}>
        <span aria-hidden="true" className="size-2 animate-pulse rounded-full bg-[#ff5a6e] motion-reduce:animate-none" />ON AIR
      </Link>
      {destinations.map(d => <Link key={d.tab} href={"/?tab=" + d.tab} prefetch={false} aria-current={here === d.tab ? "true" : undefined} className={`${item} max-md:hidden`}>{d.short}</Link>)}
      <Link href="/?tab=search" prefetch={false} aria-label="검색" title="검색" className={`${item} max-md:hidden`}><Icon name="search" size={18} /></Link>
      <AccountLinks pillClass="h-10 whitespace-nowrap rounded-full bg-[#e8eefb] px-3 transition-colors hover:bg-[#dbe5f9] md:px-4" />
    </nav>
  );
}

/** 휴대폰 아래 메뉴. 머리 띠 안에 두면 띠에 갇혀 아래에 붙지 않으므로 따로 둔다 */
export function PrimaryDock() {
  const { work, here } = usePlace();
  if (work) return null;
  return (
    <nav aria-label="광장 메뉴" className={dock.dock}>
      {destinations.map(d => <Link key={d.tab} href={"/?tab=" + d.tab} prefetch={false} aria-current={here === d.tab ? "true" : undefined}><Icon name={d.icon} />{d.short}</Link>)}
      <Link href="/?tab=search" prefetch={false}><Icon name="search" />검색</Link>
      <AccountLinks pillClass="" />
    </nav>
  );
}
