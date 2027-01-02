"use client";

import { useEffect, type ReactNode } from "react";
import { refreshMember, useMember, type Member } from "@/components/member/useMember";
import { mentorMenus, siteMenus } from "@/app/onair/corners";
import { MySide, placeKey, useHere, type Here } from "@/app/onair/MySide";
import m from "@/app/onair/my.module.css";
import { AdminBody, AdminNavProvider } from "./admin/AdminNavigation";
import w from "./work.module.css";

type Props = {
  here: Here;
  /** 멘토링 관리의 설정 안에서 고른 작은 메뉴 */
  sub?: string;
  me: Member;
  mentor?: string;
  counts?: Record<string, number>;
  todo?: readonly string[];
  /** 이름 줄 오른쪽: 멘토 고르기, 명함, 광장에서 보기 */
  tools?: ReactNode;
  children: ReactNode;
};

/** 관리 화면: 왼쪽은 MY와 같은 메뉴, 오른쪽은 고른 메뉴의 일 */
export function WorkFrame({ here, sub, tools, me, children, ...side }: Props) {
  const member = useMember() ?? me;
  // 이 화면에서 로그인하면 머리줄의 로그인 단추도 바뀐다
  useEffect(() => { refreshMember(); }, [me.role, me.name]);
  return <AdminNavProvider here={placeKey(here) + (sub ? ":" + sub : "")}>
    <div className={m.split + " " + w.split}>
      <MySide here={here} member={member} {...side}/>
      <section className={w.work}>
        <div className={w.head}><Title here={here}/>{tools}</div>
        <AdminBody>{children}</AdminBody>
      </section>
    </div>
  </AdminNavProvider>;
}

function Title({ here: at }: { here: Here }) {
  const here = useHere(at);
  const menus: readonly { id: string; label: string }[] = here.group === "admin" ? siteMenus : mentorMenus;
  return <h1>{(menus.find(x => x.id === here.id) ?? menus.find(x => x.id === at.id))?.label}</h1>;
}
