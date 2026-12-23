"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { LogoMark } from "@/components/ui/LogoMark";
import fx from "@/components/ui/toggles/toggles.module.css";
import glass from "./glass.module.css";
import { spaceOf, worlds, type World } from "./worlds";
import styles from "./subBrand.module.css";

/** 워크스페이스의 다섯 조형물. 투자자 찾기는 지원사업 바로 아래 */
const rooms: World[] = ["support", "investor", "mentor", "event", "pmf"];

/**
 * 머리 왼쪽 로고 자리: 행성 심볼(홈으로) 옆에 이 화면의 이름.
 * 이름을 누르면 워크스페이스 메뉴가 열려, 밖으로 나가지 않고 다른 메뉴로 옮겨 간다.
 * 이름은 worlds의 영문 이름(SUPPORT BRAIN · SYNAPSE …)을 로고 글꼴로 쓰고, 한글 이름은 메뉴와 화면 낭독기가 알려 준다.
 * heading: 이 이름이 화면의 제목일 때
 */
export function SubBrand({ current, heading }: { current: World; heading?: boolean }) {
  const Name = heading ? "h1" : "div";
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside);
    };
  }, [open]);

  return (
    <div ref={box} className={`${styles.brand} ${glass.island}`} data-open={open || undefined}
      onKeyDown={e => {
        if (e.key !== "Escape" || !open) return;
        e.stopPropagation();
        setOpen(false);
        button.current?.focus();
      }}>
      <Link className={styles.home} href="/" aria-label="온에어플래닛 홈" title="온에어플래닛 홈"><LogoMark className={styles.mark} /></Link>
      <Name className={styles.name}>
        <button ref={button} type="button" aria-expanded={open} aria-controls={open ? id : undefined} title={`${worlds[current].name} · 다른 메뉴로 이동`} onClick={() => setOpen(!open)}>
          <span>{worlds[current].label}</span><span className="sr-only">{worlds[current].name}</span>
          <i className={fx.moonlet} aria-hidden="true"><svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m2.5 4.5 3.5 3.5 3.5-3.5" /></svg></i>
        </button>
      </Name>
      {open && <nav id={id} className={styles.rooms} aria-label="워크스페이스 메뉴">
        {rooms.map(room => {
          const body = <><i aria-hidden="true" /><b>{worlds[room].name}</b><small>{room === current ? "지금 여기" : worlds[room].label}</small></>;
          const tone = { "--tone": worlds[room].tone } as CSSProperties;
          return room === current ? <span key={room} style={tone} aria-current="page">{body}</span>
            : <Link key={room} style={tone} href={spaceOf(room)} onClick={() => setOpen(false)}>{body}</Link>;
        })}
      </nav>}
    </div>
  );
}
