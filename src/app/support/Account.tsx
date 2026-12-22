"use client";

import { useEffect, useRef, useState } from "react";
import { MyMenu } from "@/components/member/MyMenu";
import type { Member, PersonalTab } from "@/components/member/useMember";
import { WorkspaceDialog, type Mine } from "../universe/WorkspaceDialog";

type Options = {
  mine?: Mine | null;
  remember?: () => void;
  inWorkspace?: boolean;
  /** 내 것(관심 · 일정 · 활동 · 의뢰)을 창 대신 화면 안의 유리판으로 연다 */
  onPersonal?: (tab: PersonalTab) => void;
};

/** 세 3D 화면에서 MY를 열 때 선택과 카메라 위치를 유지한다. */
export function useAccountMenu(member: Member | null | undefined, options: Options = {}) {
  const myDialog = useRef<HTMLDialogElement>(null);
  const [myOpen, setMyOpen] = useState(false);
  const [panel, setPanel] = useState<PersonalTab | null>(null);
  const { mine, remember, inWorkspace, onPersonal = setPanel } = options;
  useEffect(()=>{
    if(!member || !inWorkspace) return;
    const url=new URL(window.location.href);
    if(url.searchParams.get("tab")!=="projects") return;
    const frame=requestAnimationFrame(()=>{
      onPersonal("projects");
      url.searchParams.delete("tab");
      window.history.replaceState(window.history.state,"",url);
    });
    return ()=>cancelAnimationFrame(frame);
  },[inWorkspace,member,onPersonal]);
  const dialogs = member && <>
    <MyMenu member={member} dialog={myDialog} onPersonal={onPersonal}
      account={{
        inWorkspace,
        saved: !!mine?.liked.length,
        calendar: !!(mine?.schedule.length || mine?.activity.some(item => !item.cancelled)),
        onToggle: setMyOpen,
        onNavigate: remember,
      }} />
    {panel && <WorkspaceDialog initial={panel} onNavigate={remember} onClose={() => setPanel(null)} />}
  </>;
  return { myDialog, dialogs, paused: !!member && (myOpen || !!panel) };
}
