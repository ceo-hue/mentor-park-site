"use client";

import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { useMember } from "@/components/member/useMember";
import { Masthead, PlazaDock } from "@/app/onair/PlazaMenu";
import type { Tab } from "@/app/onair/directory";
import s from "@/app/onair/plaza.module.css";
import { MentoringShell } from "./MentoringShell";
import { ScrollUnlock } from "./ScrollUnlock";
import w from "./work.module.css";

/**
 * 멘토링 주소의 틀. 멘토링 관리와 사이트 관리는 광장 MY와 같은 화면이라 광장의 머리줄과 메뉴를 쓰고,
 * 나머지(멘토 소개 · 신청 · 기업 화면)는 멘토링 틀을 쓴다.
 * 로그인 쿠키가 /mentoring 아래에서만 읽히므로 두 관리 화면의 주소는 그대로 둔다.
 */
export function MentoringFrame({ children }: { children: ReactNode }) {
  const path = usePathname();
  return /^\/mentoring\/(admin|site)\/?$/.test(path) ? <WorkShell>{children}</WorkShell> : <MentoringShell>{children}</MentoringShell>;
}

function WorkShell({ children }: { children: ReactNode }) {
  const router = useRouter(), member = useMember();
  const navigate = (tab: Tab) => router.push(tab === "home" ? "/" : "/?tab=" + tab);
  return <div className={s.plaza + " " + w.plaza}>
    <ScrollUnlock/>
    <Masthead navigate={navigate} member={member} mine/>
    {children}
    <PlazaDock navigate={navigate}/>
  </div>;
}
