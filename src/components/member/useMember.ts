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
    .catch(() => (known = null));
  return pending;
}

/** undefined = 아직 모름, null = 로그인 안 함 */
export function useMember() {
  const [member, setMember] = useState<Member | null | undefined>(known);
  useEffect(() => {
    if (known !== undefined) return;
    let live = true;
    load().then((m) => { if (live) setMember(m); });
    return () => { live = false; };
  }, []);
  return member;
}

/** 광장(ON AIR)에서 부르는 역할 이름 */
export const PLAZA_ROLE: Record<Member["role"], string> = { company: "참여 기업", mentor: "멘토단", org: "함께하는 기관", admin: "운영" };

/** 로그인 화면으로 보내는 주소 */
export const loginHref = "/mentoring/login";
export const signupHref = "/mentoring/login?join=1";
