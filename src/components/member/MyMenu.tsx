"use client";

import { Orb } from "@/components/ui/Orb";
import { LoginLink } from "@/components/member/LoginLink";
import { LogoutButton } from "@/components/member/LogoutButton";
import Link from "next/link";
import { useLayoutEffect, useRef, type RefObject } from "react";
import { memberLogout } from "@/app/mentoring/logout-action";
import { Icon } from "@/app/onair/Icon";
import { Horizon } from "@/components/ui/toggles/Marks";
import { universeHref } from "@/app/support/journey";
import { infoHref, officesOf, workspaceTabs, PLAZA_ROLE, type Member, type PersonalTab } from "./useMember";
import styles from "./myMenu.module.css";

type DialogRef = RefObject<HTMLDialogElement | null>;

export function MyButton({ className, dialog, dot = false }: { className: string; dialog: DialogRef; dot?: boolean }) {
  return <button type="button" className={className} aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
    <Icon name="user" />MY
    {dot && <i className={styles.buttonDot} aria-label="새 관심 · 일정 있음" />}
  </button>;
}

const loginMessage = "관심 목록 · 내 일정 · 내 활동 · 프로젝트 의뢰";

export function CollectionLogin({ onClose, remember }: { onClose: () => void; remember?: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog ref={ref} className={styles.menu} aria-label="로그인 안내" data-lenis-prevent=""
    onClose={e => { if (!e.currentTarget.open) onClose(); }}
    onClick={e => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
    <div>
      <button type="button" className={styles.close} aria-label="닫기" onClick={() => ref.current?.close()}><Icon name="close" /></button>
      <header className={`night-head ${styles.head}`}>
        <h2 className={styles.ask}>로그인이 필요합니다</h2>
        <p>{loginMessage}</p>
      </header>
      <div className={styles.go}>
        <LoginLink className={styles.workspace} onClick={() => remember?.()}>로그인하기<Orb /></LoginLink>
      </div>
    </div>
  </dialog>;
}

type Props = {
  dialog: DialogRef;
  member: Member | null | undefined;
  onPersonal: (tab: PersonalTab) => void;
  /** 관심 · 내 일정에 담긴 것이 있으면 작은 점을 단다 */
  marks?: Partial<Record<PersonalTab, boolean>>;
  account?: Partial<Record<PersonalTab, boolean>> & {
    inWorkspace?: boolean;
    onToggle: (open: boolean) => void;
    onNavigate?: () => void;
  };
};

/**
 * MY 메뉴. 위에서 아래로: 누구인지(밤하늘) → 내 것(관심 · 내 일정 · 내 활동 · 내 의뢰 · 내 정보) → 관리(멘토 · 운영자만) → 내 워크스페이스 → 로그아웃.
 */
export function MyMenu({ dialog, member, onPersonal, marks, account }: Props) {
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
        <header className={`night-head ${styles.head}`}>
          <h2 className="night-word font-display">MY</h2>
          {member ? <p className={styles.identity}>
            <strong>{member.name || "회원"}</strong><em>{PLAZA_ROLE[member.role]}</em>
            {member.email && <span>{member.email}</span>}
          </p> : <p>{loginMessage}</p>}
        </header>

        {member && <div className={styles.mine}>
          {workspaceTabs.map(({ id, icon, label }) => (
            <button type="button" key={id} onClick={() => { close(); onPersonal(id); }}>
              <span><Icon name={icon} size={21} />{(account?.[id] ?? marks?.[id]) && <i className={styles.dot} aria-hidden="true" />}</span>{label}
            </button>
          ))}
          <Link href={infoHref(member)} prefetch={false} onClick={navigate}>
            <span><Icon name="user" size={21} /></span>내 정보
          </Link>
        </div>}

        {offices.length > 0 && <div className={styles.offices}>
          {offices.map(office => (
            <Link key={office.id} href={office.href} prefetch={false} onClick={navigate}>
              <Horizon /><Icon name={office.id === "mentor" ? "mentor" : "settings"} size={18} />{office.name}
            </Link>
          ))}
        </div>}

        <div className={styles.go}>
          {member && !offices.length && account && <Link className={account.inWorkspace ? styles.workspace : styles.personal} href={member.home} onClick={navigate}>
            내 작업 공간<Orb small />
          </Link>}
          {!account?.inWorkspace && (member
            ? <Link className={styles.workspace} href={universeHref} onClick={navigate}>내 워크스페이스<Orb /></Link>
            : <LoginLink className={styles.workspace} onClick={navigate}>로그인<Orb /></LoginLink>)}
        </div>
        {member && <LogoutButton action={memberLogout} className={styles.logout} />}
      </div>
    </dialog>
  );
}
