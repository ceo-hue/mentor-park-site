"use client";

import Link from "next/link";
import { LoginLink } from "@/components/member/LoginLink";
import { Icon } from "@/app/onair/Icon";
import { myHref } from "@/lib/mentoring/return-path";
import { useMember } from "./useMember";

/**
 * 위쪽 메뉴 오른쪽의 회원 버튼 하나: MY.
 * 로그인 전에는 로그인 화면으로, 로그인하면 광장의 MY 화면으로 간다.
 * 버튼 모양은 쓰는 곳의 머리 띠에 맞춰 넘겨받는다.
 */
export function AccountLinks({ pillClass }: { pillClass: string }) {
  const member = useMember();
  const cls = `inline-flex items-center gap-1.5 ${pillClass}`;
  // 회원인지 확인하는 동안은 같은 모양만 둔다 (로그인한 사람에게 로그인 링크가 깜박이지 않게)
  if (member === undefined) return <span className={cls} aria-hidden="true"><Icon name="user" size={17} />MY</span>;
  if (!member) return <LoginLink className={cls} aria-label="MY · 로그인"><Icon name="user" size={17} />MY</LoginLink>;
  return <Link className={cls} href={myHref} prefetch={false}><Icon name="user" size={17} />MY</Link>;
}
