"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { loginHref, PLAZA_ROLE, type Member } from "@/components/member/useMember";
import { memberLogout } from "@/app/mentoring/logout-action";
import styles from "./universe.module.css";

/** 우주 오른쪽 위 회원 버튼: 로그인 전에는 [로그인], 로그인하면 이름(없으면 이메일)과 로그아웃 */
/** offices: 휴대폰 머리에서 숨긴 오피스 칩을 회원 메뉴 안에 둔다 */
export function Account({ member, offices = [] }: { member: Member | null | undefined; offices?: { id: string; name: string; href: string }[] }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  if (member === undefined) return <span className={styles.chip} data-tone="member" aria-hidden="true" data-wait />;
  if (member === null) return <Link className={styles.chip} data-tone="member" href={loginHref} aria-label="로그인" title="로그인"><i aria-hidden="true" /><span><b>로그인</b><small>회원가입</small></span></Link>;

  const shown = member.name || member.email || "회원";
  return (
    <div ref={box} className={styles.accountBox} onKeyDown={e => { if (e.key === "Escape" && open) { e.preventDefault(); e.stopPropagation(); setOpen(false); } }}>
      <button className={styles.chip} data-tone="member" data-me aria-expanded={open} aria-haspopup="true" aria-label={`${shown} · 회원 메뉴`} onClick={() => setOpen(o => !o)}>
        <i aria-hidden="true" data-initial={shown.slice(0, 1).toUpperCase()} />
        <span><b>{shown}</b><small>{PLAZA_ROLE[member.role]}</small></span>
      </button>
      {open && <div className={styles.accountMenu} role="menu">
        <p><b>{member.name || "회원"}</b>{member.email && <span>{member.email}</span>}<small>{member.label}</small></p>
        <Link role="menuitem" href={member.home}>내 작업 공간</Link>
        {offices.map(o => <Link key={o.id} role="menuitem" href={o.href} className={styles.menuOffice}>{o.name}</Link>)}
        <form action={memberLogout}><button role="menuitem" type="submit">로그아웃</button></form>
      </div>}
    </div>
  );
}
