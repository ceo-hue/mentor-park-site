"use client";

import { useEffect, useRef } from "react";
import s from "./voyage.module.css";

/**
 * 마지막 장면의 배경: 은하수 아래 행성의 지평선과 그 위로 떠오르는 해.
 * 큰 그림이라 첫 화면이 다 뜬 뒤에 받는다 (data-ready).
 */
export function Sunrise() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    let timer = 0;
    const load = () => { timer = window.setTimeout(() => { el.dataset.ready = ""; }, 600); };
    if (document.readyState === "complete") load();
    else window.addEventListener("load", load, { once: true });
    return () => { clearTimeout(timer); window.removeEventListener("load", load); };
  }, []);
  return <div ref={root} className={s.dawn} aria-hidden="true">
    <div className={s.horizon}/>
    <div className={s.breath}/>
    <div className={s.sun}/>
  </div>;
}
