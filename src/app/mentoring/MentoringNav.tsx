"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { managementLogout } from "./auth-actions";

/** 멘토링 머리 메뉴: 지금 보는 곳에 밑줄. 관리 화면에 로그인한 동안에는 '멘토링' 자리가 '로그아웃'이 된다 */
export function MentoringNav() {
  const path = usePathname();
  const mine = path.startsWith("/mentoring/company");
  const signedIn = useSignedIn(path);
  const item = (on: boolean) => (on ? "whitespace-nowrap text-planet-ink underline underline-offset-8" : "whitespace-nowrap text-mute transition-colors hover:text-planet-ink");
  return (
    <>
      {/* 휴대폰에서는 로고가 홈으로 가므로 숨긴다 */}
      <Link href="/" className={`hidden sm:inline ${item(false)}`}>홈</Link>
      {signedIn ? (
        <form action={managementLogout} className="contents">
          <button className={item(false)}>로그아웃</button>
        </form>
      ) : (
        <Link href="/mentoring/mentors" className={item(!mine)} aria-current={!mine ? "page" : undefined}>멘토링</Link>
      )}
      <Link href="/mentoring/company" className={item(mine)} aria-current={mine ? "page" : undefined}>내 멘토링</Link>
      <Link href="/mentoring/inquiry" className="whitespace-nowrap rounded-full bg-planet-ink px-4 py-2 text-sm font-bold text-white transition hover:brightness-110">
        프로젝트 문의
      </Link>
    </>
  );
}

/** 관리 화면 로그인 여부. 페이지를 옮길 때마다 다시 묻는다 (로그인·로그아웃 직후 바로 바뀌도록) */
function useSignedIn(path: string) {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    let live = true;
    fetch("/mentoring/session", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { signedIn: false }))
      .then((d: { signedIn?: boolean }) => live && setSignedIn(Boolean(d.signedIn)))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [path]);
  return signedIn;
}
