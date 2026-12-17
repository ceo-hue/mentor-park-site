"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { loginHref, signupHref, useMember } from "./useMember";

/**
 * 위쪽 메뉴 오른쪽의 회원 버튼: 로그인 전에는 [로그인] [회원가입], 로그인하면 [내 워크스페이스].
 * 버튼 모양은 쓰는 곳의 머리 띠에 맞춰 넘겨받는다.
 */
export function AccountLinks({ pillClass, linkClass, after }: { pillClass: string; linkClass: string; after?: ReactNode }) {
  const member = useMember();
  if (member) {
    return <Link href={member.home} className={pillClass} title={`${member.label}${member.name ? ` · ${member.name}` : ""}`}>내 워크스페이스{after}</Link>;
  }
  return (
    <>
      <Link href={loginHref} className={linkClass}>로그인</Link>
      <Link href={signupHref} className={pillClass}>회원가입{after}</Link>
    </>
  );
}
