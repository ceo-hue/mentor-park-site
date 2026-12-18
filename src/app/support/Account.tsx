"use client";

import { useRef, useState } from "react";
import { MyMenu } from "@/components/member/MyMenu";
import type { Member, PersonalTab } from "@/components/member/useMember";
import { WorkspaceDialog, type Mine } from "../universe/WorkspaceDialog";

type Options = {
  mine?: Mine | null;
  onLoad?: (mine: Mine) => void;
  remember?: () => void;
  inWorkspace?: boolean;
};

/** 세 3D 화면에서 MY를 열 때 선택과 카메라 위치를 유지한다. */
export function useAccountMenu(member: Member | null | undefined, options: Options = {}) {
  const myDialog = useRef<HTMLDialogElement>(null);
  const [myOpen, setMyOpen] = useState(false);
  const [panel, setPanel] = useState<PersonalTab | null>(null);
  const { mine, onLoad, remember, inWorkspace } = options;
  const dialogs = member && <>
    <MyMenu member={member} dialog={myDialog} onPersonal={setPanel}
      account={{
        inWorkspace,
        saved: !!mine?.liked.length,
        calendar: !!(mine?.schedule.length || mine?.activity.length),
        onToggle: setMyOpen,
        onNavigate: remember,
      }} />
    {panel && <WorkspaceDialog initial={panel} onLoad={onLoad} onNavigate={remember} onClose={() => setPanel(null)} />}
  </>;
  return { myDialog, dialogs, paused: !!member && (myOpen || !!panel) };
}
