"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { loginHref, useMember } from "./useMember";

/**
 * 위쪽 메뉴 오른쪽의 회원 버튼 하나: 로그인 전에는 [로그인], 로그인하면 [내 워크스페이스].
 * 회원가입은 로그인 화면 안에서 안내한다. 버튼 모양은 쓰는 곳의 머리 띠에 맞춰 넘겨받는다.
 */
export function AccountLinks({ pillClass, after }: { pillClass: string; after?: ReactNode }) {
  const member = useMember();
  if (member) {
    return <Link href={member.home} className={pillClass} title={`${member.label}${member.name ? ` · ${member.name}` : ""}`}>내 워크스페이스{after}</Link>;
  }
  return <Link href={loginHref} className={pillClass}>로그인{after}</Link>;
}
