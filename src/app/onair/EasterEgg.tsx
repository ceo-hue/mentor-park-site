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
  "숨은 행성을 찾았어요. 좋은 아이디어도 곧 찾을 거예요 ✨",
  "궤도 진입 완료. 다음 정거장은 당신의 첫 고객! 🛰️",
];

/**
 * 이스터 에그: 섹션의 홀로그램 영문 제목(data-egg)을 2초 안에 다섯 번 누르면
 * 온에어플래닛 심볼(고리 달린 행성)이 혜성처럼 빛 꼬리를 끌며 화면을 가로지르고 짧은 인사말이 뜬다.
 * 움직임 줄이기 설정이면 심볼은 날지 않고 인사말만 보여 준다.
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
        {/* eslint-disable-next-line @next/next/no-img-element -- 브랜드 심볼 SVG를 그대로 띄운다 */}
        <img className={e.ship} src="/brand/symbol.svg" width={150} height={95} alt=""/>
        {[0, 1, 2, 3, 4].map(n => <b key={n} className={e.spark} style={{ ["--n" as string]: n }}/>)}
      </span>}
      <p className={e.toast}>{shot.line}</p>
    </div>}
  </div>;
}
