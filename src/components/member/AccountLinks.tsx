"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { loginHref, PLAZA_ROLE, useMember } from "./useMember";

/**
 * 위쪽 메뉴 오른쪽의 회원 버튼 하나: 로그인 전에는 [로그인], 로그인하면 [내 워크스페이스].
 * 회원가입은 로그인 화면 안에서 안내한다. role이면 광장에서 부르는 이름을 앞에 붙인다 (참여 기업 · 내 워크스페이스).
 * 버튼 모양은 쓰는 곳의 머리 띠에 맞춰 넘겨받는다.
 */
export function AccountLinks({ pillClass, after, role = false }: { pillClass: string; after?: ReactNode; role?: boolean }) {
  const member = useMember();
  if (member) {
    return (
      <Link href={member.home} className={pillClass} title={`${member.label}${member.name ? ` · ${member.name}` : ""}`}>
        {role && <span className="hidden opacity-70 sm:inline">{PLAZA_ROLE[member.role]} · </span>}내 워크스페이스{after}
      </Link>
    );
  }
  return <Link href={loginHref} className={pillClass}>로그인{after}</Link>;
}
