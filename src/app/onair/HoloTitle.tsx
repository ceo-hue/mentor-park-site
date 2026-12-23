"use client";

import { useEffect, useRef, useState, type KeyboardEventHandler, type ReactNode, type RefObject } from "react";
import c from "./sections.module.css";

type Props = {
  /** 왼쪽 홀로그램 영문 (예: MENTORS) */
  en?: string;
  /** 화면 읽기용 한글 이름. 영문이 없으면 그대로 보인다 */
  ko: string;
  /** 마우스를 올렸을 때 떠오르는 하늘. 지원사업은 은하수, 투자사는 성운, 나머지는 별밤 */
  sky?: "way" | "nebula";
  /** 오른쪽 토글이나 버튼 */
  children?: ReactNode;
  box?: RefObject<HTMLDivElement | null>;
  onKeyDown?: KeyboardEventHandler;
};

/** 마우스가 없는 기기에서 밤하늘을 보여 주는 시간 */
const GLANCE = 1600;

/**
 * 광장의 섹션 제목 줄. 평소에는 밝은 망점 위의 홀로그램 글자이고,
 * 마우스를 올리면 줄 전체에 밤하늘이 떠오르고 오른쪽 행성에 고리가 생긴다.
 * 마우스가 없는 기기에서는 제목이 화면에 들어올 때 한 번 보여 주고 돌아간다.
 */
export function HoloTitle({ en, ko, sky, children, box, onKeyDown }: Props) {
  const own = useRef<HTMLDivElement>(null);
  const row = box ?? own;
  const [night, setNight] = useState(false);
  useEffect(() => {
    const el = row.current;
    if (!el || !matchMedia("(hover: none)").matches || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let timer = 0;
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      seen.disconnect();
      setNight(true);
      timer = window.setTimeout(() => setNight(false), GLANCE);
    }, { rootMargin: "-8% 0px -30%", threshold: 1 });
    seen.observe(el);
    return () => { seen.disconnect(); clearTimeout(timer); };
  }, [row]);

  return <div ref={row} className={c.filterHeading} data-parallax data-sky={sky} data-night={night || undefined} onKeyDown={onKeyDown}>
    <h2 className={c.holoTitle}>
      {en ? <><span className={c.holoEn} aria-hidden="true" data-egg data-text={en}>{en}</span><span className={c.srOnly}>{ko}</span></> : <span>{ko}</span>}
    </h2>
    {children}
  </div>;
}
