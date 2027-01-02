"use client";

import { useEffect, useState } from "react";

/** 지금 로그인한 회원 (서버 /mentoring/me). 한 화면에서 여러 곳이 써도 한 번만 묻는다 */
export type Member = { role: "company" | "mentor" | "org" | "admin"; name: string; home: string; label: string; email?: string };

let pending: Promise<Member | null> | null = null;
let known: Member | null | undefined;

function load() {
  pending ??= fetch("/mentoring/me", { credentials: "same-origin", cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((m: Member | null) => (known = m))
    .catch(() => (known = null))
    .finally(() => { pending = null; });
  return pending;
}

const CHANGED = "onair-member";
/** 화면을 새로 열지 않고 로그인했을 때 머리줄과 메뉴에도 바로 알린다 */
export const refreshMember = () => window.dispatchEvent(new Event(CHANGED));

/** undefined = 아직 모름, null = 로그인 안 함 */
export function useMember() {
  const [member, setMember] = useState<Member | null | undefined>(known);
  useEffect(() => {
    let live = true;
    function refresh() {
      if (document.hidden) return;
      load().then(m => { if (live) setMember(m); });
    }
    refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener(CHANGED, refresh);
    window.addEventListener("pageshow", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      live = false;
      window.removeEventListener("focus", refresh);
      window.removeEventListener(CHANGED, refresh);
      window.removeEventListener("pageshow", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  return member;
}

/** 광장(ON AIR)에서 부르는 역할 이름 */
export const PLAZA_ROLE: Record<Member["role"], string> = { company: "참여 기업", mentor: "멘토단", org: "함께하는 기관", admin: "운영" };

export const personalTabs = [
  { id: "saved", label: "관심", icon: "heart" },
  { id: "calendar", label: "내 일정", icon: "calendar" },
] as const;
export const workspaceTabs = [...personalTabs, {id:"history", label:"내 활동", icon:"check"}, {id:"projects", label:"내 의뢰", icon:"cube"}] as const;
export type PersonalTab = (typeof workspaceTabs)[number]["id"];

/** 내 정보를 고치는 곳: 기업 · 기관은 워크스페이스의 정보 칸, 멘토 · 운영자는 멘토링 관리의 프로필 */
export function infoHref(member: Pick<Member, "role" | "home">) {
  if (member.role === "company") return `${member.home}#company-info`;
  if (member.role === "org") return `${member.home}#org-info`;
  return `${member.home}${member.home.includes("?") ? "&" : "?"}tab=profile`;
}

/** 참가자의 내 멘토링: 광장 MY에서 회차마다 일정과 멘토링 일지를 본다 */
export const myMentoringHref = "/?tab=mentoring";

/** 홈과 광장 MY, 3D 공간에서 같은 관리 메뉴와 멘토별 주소를 사용한다. */
export function officesOf(member: Pick<Member, "role" | "home"> | null | undefined) {
  if (!member) return [];
  if (member.role === "company") return [{ id: "company", label: "MENTORING", name: "내 멘토링", href: myMentoringHref }];
  if (member.role === "org") return [{ id: "org", label: "AGENCY", name: "기관 관리", href: member.home }];
  const links = [{ id: "mentor", label: "MENTOR OFFICE", name: "멘토링 관리", href: member.home }];
  if (member.role === "admin") {
    links.push({ id: "admin", label: "ADMIN OFFICE", name: "사이트 관리", href: "/mentoring/site" });
  }
  return links;
}

/** 로그인 화면으로 보내는 주소 */
export const loginHref = "/mentoring/login";
export const signupHref = "/mentoring/login?join=1";
