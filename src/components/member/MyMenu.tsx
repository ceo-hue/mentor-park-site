"use client";

import Link from "next/link";
import type { RefObject } from "react";
import { memberLogout } from "@/app/mentoring/logout-action";
import { Icon } from "@/app/onair/Icon";
import { universeHref } from "@/app/support/journey";
import { infoHref, loginHref, officesOf, personalTabs, PLAZA_ROLE, type Member, type PersonalTab } from "./useMember";
import styles from "./myMenu.module.css";

type DialogRef = RefObject<HTMLDialogElement | null>;

export function MyButton({ className, dialog, dot = false }: { className: string; dialog: DialogRef; dot?: boolean }) {
  return <button type="button" className={className} aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
    <Icon name="user" />MY
    {dot && <i className={styles.buttonDot} aria-label="새 관심 · 일정 있음" />}
  </button>;
}

type Props = {
  dialog: DialogRef;
  member: Member | null | undefined;
  onPersonal: (tab: PersonalTab) => void;
  needsLogin?: boolean;
  /** 관심 · 내 일정에 담긴 것이 있으면 작은 점을 단다 */
  marks?: Partial<Record<PersonalTab, boolean>>;
  account?: Partial<Record<PersonalTab, boolean>> & {
    inWorkspace?: boolean;
    onToggle: (open: boolean) => void;
    onNavigate?: () => void;
  };
};

/**
 * MY 메뉴. 위에서 아래로: 누구인지 → 내 것(관심 · 내 일정 · 내 활동 · 내 정보) → 관리(멘토 · 운영자만) → 내 워크스페이스 → 로그아웃.
 */
export function MyMenu({ dialog, member, onPersonal, needsLogin = false, marks, account }: Props) {
  const offices = officesOf(member);
  function close() { dialog.current?.close(); }
  function navigate() {
    account?.onNavigate?.();
    close();
  }
  const mine = [...personalTabs, ...(member ? [{ id: "history", label: "내 활동", icon: "check" } as const] : [])];
  return (
    <dialog ref={dialog} className={styles.menu} aria-label="MY" data-lenis-prevent=""
      onToggle={e => account?.onToggle(e.currentTarget.open)}
      onClick={e => { if (e.target === e.currentTarget) close(); }}>
      <div>
        <button type="button" className={styles.close} aria-label="닫기" onClick={close}><Icon name="close" /></button>
        <h2>MY</h2>
        {member ? <p className={styles.identity}>
          <strong>{member.name || "회원"}</strong><em>{PLAZA_ROLE[member.role]}</em>
          {member.email && <span>{member.email}</span>}
        </p> : <p>{needsLogin ? "지원사업을 관심 목록에 저장하려면 로그인해 주세요." : "관심 프로그램과 일정을 확인하세요."}</p>}

        <p className={styles.label}>내 것</p>
        <div className={styles.mine} data-count={mine.length + (member ? 1 : 0)}>
          {mine.map(({ id, icon, label }) => (
            <button type="button" key={id} onClick={() => { close(); onPersonal(id); }}>
              <Icon name={icon} size={20} />{label}
              {(account?.[id] ?? marks?.[id]) && <i className={styles.dot} aria-hidden="true" />}
            </button>
          ))}
          {member && <Link href={infoHref(member)} prefetch={false} onClick={navigate}>
            <Icon name="user" size={20} />내 정보
          </Link>}
        </div>

        {offices.length > 0 && <>
          <p className={styles.label}>관리</p>
          <div className={styles.offices}>
            {offices.map(office => (
              <Link key={office.id} href={office.href} prefetch={false} onClick={navigate}>
                <Icon name={office.id === "mentor" ? "mentor" : "settings"} size={17} />{office.name}
              </Link>
            ))}
          </div>
        </>}

        <div className={styles.go}>
          {member && !offices.length && account && <Link className={account.inWorkspace ? styles.workspace : styles.personal} href={member.home} onClick={navigate}>
            내 작업 공간 <Icon name="arrow" />
          </Link>}
          {!account?.inWorkspace && <Link className={styles.workspace} href={member ? universeHref : loginHref} onClick={navigate}>
            {member ? "내 워크스페이스" : "로그인"} <Icon name="arrow" />
          </Link>}
        </div>
        {member && <form action={memberLogout}>
          <button className={styles.logout} type="submit">로그아웃</button>
        </form>}
      </div>
    </dialog>
  );
}
