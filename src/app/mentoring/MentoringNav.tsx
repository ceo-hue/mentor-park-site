"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** 멘토링 머리 메뉴: 지금 보는 곳에 밑줄 */
export function MentoringNav() {
  const path = usePathname();
  const mine = path.startsWith("/mentoring/company");
  const item = (on: boolean) => (on ? "whitespace-nowrap text-planet-ink underline underline-offset-8" : "whitespace-nowrap text-mute transition-colors hover:text-planet-ink");
  return (
    <>
      {/* 휴대폰에서는 로고가 홈으로 가므로 숨긴다 */}
      <Link href="/" className={`hidden sm:inline ${item(false)}`}>홈</Link>
      <Link href="/mentoring/mentors" className={item(!mine)} aria-current={!mine ? "page" : undefined}>멘토링</Link>
      <Link href="/mentoring/company" className={item(mine)} aria-current={mine ? "page" : undefined}>내 멘토링</Link>
      <Link href="/mentoring/inquiry" className="whitespace-nowrap rounded-full bg-planet-ink px-4 py-2 text-sm font-bold text-white transition hover:brightness-110">
        프로젝트 문의
      </Link>
    </>
  );
}
