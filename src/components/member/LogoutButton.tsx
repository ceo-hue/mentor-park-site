"use client";

import { useRef } from "react";
import { BlackHole } from "@/components/ui/toggles/Marks";
import { engulf } from "@/components/ui/toggles/effects";
import styles from "./logout.module.css";

/** 로그아웃. 들어가는 버튼의 토성과 짝을 이루는 블랙홀: 누르면 보던 창이 빨려 들어가며 바로 로그아웃한다. */
export function LogoutButton({ action, className = "" }: { action: () => Promise<void>; className?: string }) {
  const button = useRef<HTMLButtonElement>(null);
  return <form action={action} onSubmit={() => { if (button.current) engulf(button.current); }}>
    <button ref={button} type="submit" className={`${styles.out} ${className}`}><span>로그아웃</span><BlackHole /></button>
  </form>;
}
