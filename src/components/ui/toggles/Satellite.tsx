"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import styles from "./toggles.module.css";

/**
 * 메뉴와 탭: 작은 위성이 지금 화면의 메뉴 아래에 머물다가, 다른 메뉴를 고르면 포물선으로 날아간다.
 * 자리 잡을 상자(position이 있는 부모)의 자식으로 두고 at 에 지금 화면을 넘긴다.
 * 스크롤처럼 화면 밖에서 고른 것이 바뀌는 메뉴는 at 대신 follow 를 켠다.
 * 여러 줄로 놓이는 묶음은 track 을 켜면 고른 것의 아랫선을 따라간다. 색은 고른 글자의 색, 바꾸려면 tone.
 */
export function Satellite({ at = "", follow = false, className = "", track = false, tone }: { at?: string; follow?: boolean; className?: string; track?: boolean; tone?: string }) {
  const dot = useRef<HTMLElement>(null);
  const spot = useRef<[number, number]>(undefined);
  const place = (fly: boolean) => {
    const el = dot.current, box = el?.parentElement;
    if (!el || !box) return; // 화면이 바뀌며 이미 사라진 뒤
    const on = (box.querySelector<HTMLElement>("[aria-current=page],[aria-current=step],[aria-current=true],[aria-selected=true],[aria-pressed=true]")
      ?? box.querySelector<HTMLElement>("[aria-expanded=true]"));
    el.hidden = !on || !box.offsetWidth;
    if (!on || el.hidden) { spot.current = undefined; return; }
    const r = on.getBoundingClientRect();
    const o = box.getBoundingClientRect();
    const x = r.left + r.width / 2 - o.left - box.clientLeft + box.scrollLeft;
    const y = track ? r.bottom - o.top - box.clientTop + box.scrollTop - 3.5 : 0;
    const from = spot.current;
    spot.current = [x, y];
    el.style.left = x + "px";
    if (track) el.style.top = y + "px";
    el.style.color = tone ?? getComputedStyle(on).color;
    if (!fly || from === undefined || Math.abs(from[0] - x) + Math.abs(from[1] - y) < 1 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.animate(Array.from({ length: 15 }, (_, i) => {
      const t = i / 14, up = Math.sin(t * Math.PI);
      return { transform: `translate(${(from[0] - x) * (1 - t)}px,${(from[1] - y) * (1 - t) - up * 26}px) scale(${1 + up * .4})` };
    }), { duration: 480, easing: "cubic-bezier(.4,0,.3,1)" });
  };
  useLayoutEffect(() => place(true), [at]);
  useEffect(() => {
    const watch = new ResizeObserver(() => place(false));
    watch.observe(dot.current!.parentElement!);
    const moved = new MutationObserver(() => place(true));
    if (follow) moved.observe(dot.current!.parentElement!, { subtree: true, attributeFilter: ["aria-current"] });
    return () => { watch.disconnect(); moved.disconnect(); };
  }, [follow]);
  return <i ref={dot} className={styles.satellite + " " + className} aria-hidden="true" data-own="" hidden />;
}
