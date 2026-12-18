"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { Icon } from "@/app/onair/Icon";
import { WorkspaceDialog } from "@/app/universe/WorkspaceDialog";
import { MyButton, MyMenu } from "./MyMenu";
import { loginHref, useMember, type PersonalTab } from "./useMember";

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
  if (!member) {
    return <Link href={loginHref} className={cls} aria-label="MY · 로그인"><Icon name="user" size={17} />MY</Link>;
  }
  return <>
    <MyButton className={cls} dialog={myDialog} />
    <MyMenu member={member} dialog={myDialog} onPersonal={setPanel} />
    {panel && <WorkspaceDialog initial={panel} onClose={() => setPanel(null)} />}
  </>;
}
