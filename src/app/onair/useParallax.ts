"use client";

import { useEffect, type RefObject } from "react";

/**
 * 컨트롤드 패럴렉스: data-parallax가 달린 요소마다 화면에서의 위치를 --p(-1 ~ 1)로 적어 준다.
 * 화면 한가운데면 0, 화면 아래쪽에서 올라오는 중이면 양수, 위로 지나가면 음수.
 * 얼마나 움직일지는 CSS가 --p로 정한다 (요소마다 다른 속도 = 깊이감).
 * 움직임 줄이기 설정이면 아무것도 하지 않는다.
 */
export function useParallax(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const box = root.current;
    if (!box || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let frame = 0;
    const update = () => {
      frame = 0;
      const h = window.innerHeight;
      box.querySelectorAll<HTMLElement>("[data-parallax]").forEach(el => {
        const r = el.getBoundingClientRect();
        if (r.bottom < -h * 0.5 || r.top > h * 1.5) return; // 멀리 있는 요소는 건드리지 않는다
        const p = (r.top + r.height / 2 - h / 2) / h;
        el.style.setProperty("--p", Math.max(-1, Math.min(1, p)).toFixed(3));
      });
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };

    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    // 탭을 바꿔 새 제목이 생기면 바로 위치를 적는다.
    const mo = new MutationObserver(schedule);
    mo.observe(box, { childList: true, subtree: true });

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      mo.disconnect();
    };
  }, [root]);
}
