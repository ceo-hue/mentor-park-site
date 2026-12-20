"use client";

import { useEffect, useState, type RefObject } from "react";
import e from "./easter.module.css";

/** 이만큼 안에 이 횟수만큼 누르면 발사된다. */
const TAPS = 5;
const WINDOW_MS = 2000;
/** 우주선이 화면을 가로지르는 시간 + 인사말이 머무는 시간. */
const SHOW_MS = 3200;

const LINES = [
  "ON AIR 발사! 오늘도 창업 화이팅 🚀",
  "숨은 우주선을 찾았어요. 좋은 아이디어도 곧 찾을 거예요 ✨",
  "궤도 진입 완료. 다음 정거장은 당신의 첫 고객! 🛰️",
];

/**
 * 이스터 에그: 섹션의 홀로그램 영문 제목(data-egg)을 2초 안에 다섯 번 누르면
 * 작은 우주선이 화면을 가로질러 날아가고 짧은 인사말이 뜬다.
 * 움직임 줄이기 설정이면 우주선은 날지 않고 인사말만 보여 준다.
 */
export function EasterEgg({ root }: { root: RefObject<HTMLElement | null> }) {
  const [shot, setShot] = useState<{ id: number; line: string; still: boolean } | null>(null);

  useEffect(() => {
    const box = root.current;
    if (!box) return;
    let taps: number[] = [];
    let launches = 0;
    let timer = 0;
    const click = (ev: MouseEvent) => {
      if (!(ev.target as HTMLElement).closest("[data-egg]")) return;
      const now = performance.now();
      taps = [...taps.filter(t => now - t < WINDOW_MS), now];
      if (taps.length < TAPS) return;
      taps = [];
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      setShot({ id: now, line: LINES[launches++ % LINES.length], still });
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setShot(null), SHOW_MS);
    };
    box.addEventListener("click", click);
    return () => { box.removeEventListener("click", click); window.clearTimeout(timer); };
  }, [root]);

  return <div className={e.layer} aria-live="polite">
    {shot && <div key={shot.id} data-still={shot.still || undefined}>
      {!shot.still && <span className={e.flight} aria-hidden="true">
        <i className={e.trail}/>
        <svg className={e.ship} viewBox="0 0 64 64">
          <defs>
            <linearGradient id="egg-body" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#ffffff"/><stop offset="1" stopColor="#c9d6ff"/>
            </linearGradient>
            <linearGradient id="egg-fin" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#7c5cff"/><stop offset=".5" stopColor="#225fca"/><stop offset="1" stopColor="#13b7c9"/>
            </linearGradient>
          </defs>
          <path d="M32 4c9 8 13 19 13 31l-5 9H24l-5-9C19 23 23 12 32 4z" fill="url(#egg-body)" stroke="#1a3d86" strokeWidth="2"/>
          <circle cx="32" cy="25" r="6" fill="#13b7c9" stroke="#1a3d86" strokeWidth="2"/>
          <path d="M19 35l-8 10 10-1M45 35l8 10-10-1" fill="url(#egg-fin)" stroke="#1a3d86" strokeWidth="2" strokeLinejoin="round"/>
          <path d="M26 46c0 6 3 10 6 13 3-3 6-7 6-13z" fill="#ff7ad9"/>
          <path d="M29 46c0 4 1.5 7 3 9 1.5-2 3-5 3-9z" fill="#ffe17a"/>
        </svg>
        {[0, 1, 2, 3, 4].map(n => <b key={n} className={e.spark} style={{ ["--n" as string]: n }}/>)}
      </span>}
      <p className={e.toast}>{shot.line}</p>
    </div>}
  </div>;
}
