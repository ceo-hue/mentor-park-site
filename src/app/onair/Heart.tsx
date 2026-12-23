"use client";

import { useEffect, useRef } from "react";
import { starBirth } from "@/components/ui/Stardust";
import { Icon } from "./Icon";
import s from "./plaza.module.css";

/** 관심 하트: 담는 순간에만 새 별이 태어나듯 빛이 터지고, 뺄 때는 조용하다. 저장이 된 뒤에만 터진다. */
export function Heart({title, on, disabled, toggle}: { title: string; on: boolean; disabled: boolean; toggle: () => void }) {
  const button = useRef<HTMLButtonElement>(null);
  const pressed = useRef(false);
  useEffect(()=>{
    if(on && pressed.current) starBirth(button.current!);
    pressed.current = false;
  },[on]);
  return <button ref={button} className={s.heart} disabled={disabled} aria-label={title+(on?" 관심 해제":" 관심 저장")} aria-pressed={on}
    onClick={()=>{pressed.current=!on;toggle();}}>
    <Icon name="heart" size={19} filled={on}/>
  </button>;
}
