"use client";

import { LoginLink } from "@/components/member/LoginLink";
import { useRef, useState } from "react";
import { Icon } from "@/app/onair/Icon";
import { WorkspaceDialog } from "@/app/universe/WorkspaceDialog";
import { MyButton, MyMenu } from "./MyMenu";
import { useMember, type PersonalTab } from "./useMember";

/**
 * 위쪽 메뉴 오른쪽의 회원 버튼 하나: MY.
 * 로그인 전에는 로그인 화면으로, 로그인하면 MY 메뉴(관심 · 내 일정 · 오피스 · 내 워크스페이스 · 로그아웃)가 열린다.
 * 버튼 모양은 쓰는 곳의 머리 띠에 맞춰 넘겨받는다.
 */
export function AccountLinks({ pillClass }: { pillClass: string }) {
  const member = useMember();
  const myDialog = useRef<HTMLDialogElement>(null);
  const [panel, setPanel] = useState<PersonalTab | null>(null);
  const cls = `inline-flex items-center gap-1.5 ${pillClass}`;
  // 회원인지 확인하는 동안은 같은 모양만 둔다 (로그인한 사람에게 로그인 링크가 깜박이지 않게)
  if (member === undefined) return <span className={cls} aria-hidden="true"><Icon name="user" size={17} />MY</span>;
  if (!member) {
    return <LoginLink className={cls} aria-label="MY · 로그인"><Icon name="user" size={17} />MY</LoginLink>;
  }
  return <>
    <MyButton className={cls} dialog={myDialog} />
    <MyMenu member={member} dialog={myDialog} onPersonal={setPanel}
      account={{ saved: false, calendar: false, onToggle: () => {} }} />
    {panel && <WorkspaceDialog initial={panel} onClose={() => setPanel(null)} />}
  </>;
}
