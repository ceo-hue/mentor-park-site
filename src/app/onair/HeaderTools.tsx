import { useEffect, useRef, useState } from "react";
import { LoginLink } from "@/components/member/LoginLink";
import { LogoutButton } from "@/components/member/LogoutButton";
import type { Member } from "@/components/member/useMember";
import { Orb } from "@/components/ui/Orb";
import { memberLogout } from "@/app/mentoring/logout-action";
import { Icon } from "./Icon";
import { PlacePicker } from "./PlacePicker";
import { placeName, usePlace } from "./place";
import h from "./header.module.css";

/** 머리줄의 오른쪽: 로그인(또는 로그아웃)과 설정. 휴대폰에서는 설정 하나에 함께 담는다 */
export function HeaderTools({ member, info, hidden }: { member: Member | null | undefined; info: () => void; hidden: boolean }) {
  const box = useRef<HTMLDivElement>(null), gear = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false), [asking, setAsking] = useState(false);
  const place = usePlace(), shown = open && !hidden;
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); gear.current?.focus(); } };
    document.addEventListener("pointerdown", away); document.addEventListener("focusin", away); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("focusin", away); document.removeEventListener("keydown", key); };
  }, [open]);
  // 회원인지 확인하는 동안은 비워 둔다 (로그인한 사람에게 로그인 버튼이 깜박이지 않게)
  const door = (className: string) => member ? <LogoutButton action={memberLogout} className={className}/>
    : member === null && <LoginLink className={className}>로그인<Orb small/></LoginLink>;
  return <div className={h.tools} ref={box}>
    <div className={h.wide}>{door(h.door)}</div>
    <button ref={gear} type="button" className={h.gear} aria-label="설정" title="설정" aria-expanded={shown} aria-controls="plaza-settings" onClick={() => setOpen(!shown)}><Icon name="settings" size={20}/></button>
    <div id="plaza-settings" className={h.menu} role="group" aria-label="설정" hidden={!shown}>
      <button type="button" onClick={() => { setOpen(false); setAsking(true); }}><Icon name="pin" size={19}/>내 위치<b>{place ? placeName(place) : "고르기"}</b></button>
      {member && <button type="button" onClick={() => { setOpen(false); info(); }}><Icon name="user" size={19}/>내 정보<b>{member.name}</b></button>}
      <div className={h.narrow}>{door(h.door)}</div>
    </div>
    {asking && <PlacePicker place={place} close={() => setAsking(false)} done={() => {}}/>}
  </div>;
}
