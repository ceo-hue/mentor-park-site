"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { managementLogout } from "./auth-actions";
import { useSignedIn } from "./useSignedIn";
import SupportReturn from "@/app/support/SupportReturn";
import PrimaryNav from "@/app/support/PrimaryNav";
import { consult } from "@/app/support/hierarchy";

/**
 * 멘토링 머리 메뉴: 지금 보는 곳에 밑줄. 보는 사람에 따라 바뀐다.
 * - 관리 화면: 홈 · 멘토 보기 · 로그아웃 (방문자용 '내 멘토링'·'프로젝트 문의'는 뺀다)
 * - 로그인한 채 다른 멘토링 화면: 홈 · 관리페이지 · 로그아웃
 * - 방문자: 사이트 주 메뉴 4개(넓은 화면) · 내 멘토링 · 상담 신청
 * (메인 페이지 머리 메뉴도 같은 이름: motion/Chrome.tsx. 메인은 관리페이지만 더하고 로그아웃은 관리페이지 안에서)
 */
export function MentoringNav() {
  const path = usePathname();
  const mine = path.startsWith("/mentoring/company");
  const admin = path.startsWith("/mentoring/admin") || path.startsWith("/mentoring/site");
  const signedIn = useSignedIn(path);
  const item = (on: boolean) => (on ? "whitespace-nowrap text-planet-ink underline underline-offset-8" : "whitespace-nowrap text-mute transition-colors hover:text-planet-ink");
  const logout = (
    <form action={managementLogout} className="contents">
      <button className="whitespace-nowrap rounded-full border border-ink/15 bg-white px-4 py-2 text-sm font-bold text-ink transition hover:border-planet-ink hover:text-planet-ink">로그아웃</button>
    </form>
  );
  // 관리 화면은 주소만 보고 바로 정한다 (로그인 확인을 기다리는 동안 방문자 메뉴가 깜박이지 않게)
  if (admin || signedIn) {
    return (
      <>
        <Link href="/" className={item(false)}>홈</Link>
        {admin ? (
          <Link href="/mentoring/mentors" className={item(false)}>멘토 보기</Link>
        ) : (
          <Link href="/mentoring/admin" className={item(false)}>관리페이지</Link>
        )}
        {signedIn && logout}
      </>
    );
  }
  return (
    <>
      {/* 휴대폰에서는 로고가 홈으로 가므로 숨긴다 */}
      {/* 지원사업 화면에서 왔으면 홈 대신 '← 지원사업' */}
      <SupportReturn className="hidden whitespace-nowrap text-planet-ink hover:underline sm:inline">
        <Link href="/" className={`hidden sm:inline ${item(false)}`}>홈</Link>
      </SupportReturn>
      <PrimaryNav action={false} />
      <Link href="/mentoring/mentors" className={`lg:hidden ${item(!mine)}`} aria-current={!mine ? "page" : undefined}>멘토링</Link>
      <Link href="/mentoring/company" className={item(mine)} aria-current={mine ? "page" : undefined}>내 멘토링</Link>
      <Link href={consult.href} className="whitespace-nowrap rounded-full bg-planet-ink px-4 py-2 text-sm font-bold text-white transition hover:brightness-110">
        {consult.label}
      </Link>
    </>
  );
}
