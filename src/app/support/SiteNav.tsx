"use client";

import Link from "next/link";
import type { Member } from "@/components/member/useMember";
import { Account } from "./Account";
import styles from "./universe.module.css";

/** 멘토는 멘토 오피스, 운영 관리자는 멘토 · 관리자 오피스로 가는 길 */
export function officesOf(member: { role: string; home: string } | null | undefined) {
  if (member?.role === "mentor") return [{ id: "mentor", label: "MENTOR OFFICE", name: "멘토 오피스", href: member.home }];
  if (member?.role === "admin") return [
    { id: "mentor", label: "MENTOR OFFICE", name: "멘토 오피스", href: "/mentoring/admin" },
    { id: "admin", label: "ADMIN OFFICE", name: "관리자 오피스", href: "/mentoring/site" },
  ];
  return [];
}

/** 오른쪽 위 바로가기: ON AIR 광장 · 오피스 · (온에어 스페이스) · 로그인/회원. 온에어 스페이스와 지원사업 · 투자자 화면이 같이 쓴다
 * space: 지원사업 · 투자자 화면에서 온에어 스페이스(나의 우주)로 나가는 버튼 */
export function SiteNav({ member, remember, compact, className, space }: { member: Member | null | undefined; remember?: () => void; compact?: boolean; className?: string; space?: (() => void) | string }) {
  return (
    <div className={`${styles.side} ${className ?? ""}`} data-compact={compact || undefined}>
      <Link className={styles.chip} data-tone="onair" href="/onair" onClick={remember} aria-label="ON AIR 광장" title="ON AIR 광장">
        <i aria-hidden="true" /><span><b>ON AIR</b><small>광장</small></span>
      </Link>
      {officesOf(member).map(o => <Link key={o.id} className={styles.chip} data-tone={o.id} href={o.href} onClick={remember} aria-label={o.name} title={o.name}>
        <i aria-hidden="true" /><span><b>{o.name}</b><small>{o.label}</small></span>
      </Link>)}
      {typeof space === "function" && <button type="button" className={styles.chip} data-tone="space" onClick={space} aria-label="온에어 스페이스" title="온에어 스페이스">
        <i aria-hidden="true" /><span><b>온에어 스페이스</b><small>MY SPACE</small></span>
      </button>}
      {typeof space === "string" && <Link className={styles.chip} data-tone="space" href={space} aria-label="온에어 스페이스" title="온에어 스페이스">
        <i aria-hidden="true" /><span><b>온에어 스페이스</b><small>MY SPACE</small></span>
      </Link>}
      <Account member={member} offices={compact ? officesOf(member) : undefined} />
    </div>
  );
}
