"use client";

import Link from "next/link";
import type { RefObject } from "react";
import { memberLogout } from "@/app/mentoring/logout-action";
import { Icon } from "@/app/onair/Icon";
import { universeHref } from "@/app/support/journey";
import { loginHref, officesOf, personalTabs, PLAZA_ROLE, type Member, type PersonalTab } from "./useMember";
import styles from "./myMenu.module.css";

type DialogRef = RefObject<HTMLDialogElement | null>;

export function MyButton({ className, dialog }: { className: string; dialog: DialogRef }) {
  return <button type="button" className={className} aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
    <Icon name="user" />MY
  </button>;
}

type Props = {
  dialog: DialogRef;
  member: Member | null | undefined;
  onPersonal: (tab: PersonalTab) => void;
  needsLogin?: boolean;
  account?: Partial<Record<PersonalTab, boolean>> & {
    inWorkspace?: boolean;
    onToggle: (open: boolean) => void;
    onNavigate?: () => void;
  };
};

export function MyMenu({ dialog, member, onPersonal, needsLogin = false, account }: Props) {
  const offices = officesOf(member);
  function close() { dialog.current?.close(); }
  function navigate() {
    account?.onNavigate?.();
    close();
  }
  return (
    <dialog ref={dialog} className={styles.menu} aria-label="MY" data-lenis-prevent=""
      onToggle={e => account?.onToggle(e.currentTarget.open)}
      onClick={e => { if (e.target === e.currentTarget) close(); }}>
      <div>
        <button type="button" className={styles.close} aria-label="닫기" onClick={close}><Icon name="close" /></button>
        <h2>MY</h2>
        {account && member ? <p className={styles.identity}>
          <strong>{member.name || "회원"}</strong> · {PLAZA_ROLE[member.role]}
          {member.email && <span>{member.email}</span>}
        </p> : <p>{needsLogin && !member ? "지원사업을 관심 목록에 저장하려면 로그인해 주세요."
          : member ? PLAZA_ROLE[member.role] : "관심 프로그램과 일정을 확인하세요."}</p>}
        <div className={styles.links}>
          {personalTabs.map(({ id, icon, label }) => (
            <button type="button" key={id} onClick={() => { close(); onPersonal(id); }}>
              <Icon name={icon} size={17} />{label}
              {account?.[id] && <i className={styles.dot} aria-hidden="true" />}
            </button>
          ))}
          {member && <button className={styles.history} type="button" onClick={() => { close(); onPersonal("history"); }}>
            <Icon name="check" size={17} />내 활동
          </button>}
          {offices.map(office => (
            <Link key={office.id} href={office.href} prefetch={false} onClick={navigate}>
              <Icon name={office.id === "mentor" ? "mentor" : "settings"} size={17} />{office.name}
            </Link>
          ))}
        </div>
        {account && member && !offices.length && <Link className={account.inWorkspace ? styles.workspace : styles.personal} href={member.home} onClick={navigate}>
          내 작업 공간 <Icon name="arrow" />
        </Link>}
        {!account?.inWorkspace && <Link className={styles.workspace} href={member ? universeHref : loginHref} onClick={navigate}>
          {member ? "내 워크스페이스" : "로그인"} <Icon name="arrow" />
        </Link>}
        {account && member && <form action={memberLogout}>
          <button className={styles.logout} type="submit">로그아웃</button>
        </form>}
      </div>
    </dialog>
  );
}
