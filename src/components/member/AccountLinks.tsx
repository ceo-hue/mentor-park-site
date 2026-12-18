"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { loginHref, PLAZA_ROLE, useMember } from "./useMember";

/**
 * 위쪽 메뉴 오른쪽의 회원 버튼 하나: 로그인 전에는 [로그인], 로그인하면 [내 워크스페이스].
 * 회원가입은 로그인 화면 안에서 안내한다. role이면 광장에서 부르는 이름을 앞에 붙인다 (참여 기업 · 내 워크스페이스).
 * 버튼 모양은 쓰는 곳의 머리 띠에 맞춰 넘겨받는다.
 */
export function AccountLinks({ pillClass, after, role = false, space = false }: { pillClass: string; after?: ReactNode; role?: boolean; space?: boolean }) {
  const member = useMember();
  // 홈: 로그인한 사람은 바로 창업자 공간(나의 우주)으로
  if (member && space) return <Link href="/universe" className={pillClass} title={`${member.label}${member.name ? ` · ${member.name}` : ""}`}>온에어 스페이스{after}</Link>;
  if (member) {
    return (
      <Link href={member.home} className={pillClass} title={`${member.label}${member.name ? ` · ${member.name}` : ""}`}>
        {role && <span className="hidden opacity-70 sm:inline">{PLAZA_ROLE[member.role]} · </span>}내 워크스페이스{after}
      </Link>
    );
  }
  return <Link href={loginHref} className={pillClass}>로그인{after}</Link>;
}
