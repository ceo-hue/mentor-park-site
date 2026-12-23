"use client";

import { useEffect, useRef } from "react";
import styles from "./toggles.module.css";

/**
 * 여러 개 고르기: 고른 것마다 별이 켜지고, 별끼리 선으로 이어져 나만의 별자리가 된다.
 * 고르는 버튼(aria-pressed)이나 체크 칸을 담은 상자의 마지막 자식으로 두고, 상자에 sky 를 입힌다.
 */
export function Constellation() {
  const lines = useRef<SVGSVGElement>(null);
  const stars = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const box = lines.current!.parentElement!;
    let before = new Set<string>();
    const draw = () => {
      if (!lines.current || !stars.current) return; // 화면을 떠나는 중
      const o = box.getBoundingClientRect();
      const x0 = o.left + box.clientLeft - box.scrollLeft, y0 = o.top + box.clientTop - box.scrollTop;
      const picked = [...box.querySelectorAll<HTMLElement>("[aria-pressed=true],label:has(:checked)")].map(el => {
        const r = el.getBoundingClientRect();
        return { name: el.textContent ?? "", x: r.right - x0 - Math.min(16, r.width / 4), y: r.top - y0 };
      });
      const fresh = (name: string) => before.has(name) ? "" : " data-new";
      // 가장 가까운 별끼리 잇는다 (선이 다른 글자 위를 덜 지나가게)
      const joined = picked.slice(0, 1), rest = picked.slice(1);
      const pairs: [typeof picked[0], typeof picked[0]][] = [];
      while (rest.length) {
        const near = rest.flatMap(b => joined.map(a => ({ a, b, far: Math.hypot(a.x - b.x, a.y - b.y) })))
          .reduce((m, n) => n.far < m.far ? n : m);
        pairs.push([near.a, near.b]);
        joined.push(near.b);
        rest.splice(rest.indexOf(near.b), 1);
      }
      lines.current.innerHTML = pairs.map(([a, b]) => {
        return `<path pathLength="1" d="M${a.x} ${a.y}L${b.x} ${b.y}"${fresh(a.name) || fresh(b.name)}/>`;
      }).join("");
      stars.current.innerHTML = picked.map(p => `<circle cx="${p.x}" cy="${p.y}" r="3.4"${fresh(p.name)}/>`).join("");
      before = new Set(picked.map(p => p.name));
      watch.takeRecords();
    };
    const watch = new MutationObserver(draw);
    watch.observe(box, { subtree: true, childList: true, attributes: true, attributeFilter: ["aria-pressed"] });
    const size = new ResizeObserver(draw);
    size.observe(box);
    box.addEventListener("change", draw);
    return () => { watch.disconnect(); size.disconnect(); box.removeEventListener("change", draw); };
  }, []);
  return <>
    <svg ref={lines} className={styles.lines} aria-hidden="true" />
    <svg ref={stars} className={styles.stars} aria-hidden="true" data-own="" />
  </>;
}
