"use client";

import { useEffect, type RefObject } from "react";

/** 버튼이 마우스 쪽으로 끌려가는 비율 (포인터와 중심 사이 거리의 몇 배). */
const PULL = 0.28;
/** 아무리 멀리 당겨도 이 이상 움직이지 않는다 (px). */
const MAX_SHIFT = 9;
/** 버튼 가장자리에서 이만큼 바깥부터 끌림이 시작된다 (px). */
const REACH = 36;

/**
 * 마그네틱 버튼: data-magnetic이 달린 요소가 가까이 온 마우스 쪽으로 살짝 끌려간다.
 * 움직임은 CSS 변수 --mx, --my로 넘기고, 얼마나 부드럽게 따라갈지는 CSS가 정한다.
 * 마우스가 없는 기기(휴대폰·태블릿)와 움직임 줄이기 설정에서는 아무것도 하지 않는다.
 */
export function useMagnetic(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const box = root.current;
    if (!box) return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let frame = 0;
    let x = 0, y = 0;
    const magnets = () => box.querySelectorAll<HTMLElement>("[data-magnetic]");
    const release = (el: HTMLElement) => {
      if (!el.style.getPropertyValue("--mx")) return;
      el.style.removeProperty("--mx");
      el.style.removeProperty("--my");
    };
    const update = () => {
      frame = 0;
      magnets().forEach(el => {
        // 지금 끌려간 만큼을 빼고 원래 자리의 중심으로 거리를 잰다.
        const r = el.getBoundingClientRect();
        const mx = parseFloat(el.style.getPropertyValue("--mx")) || 0;
        const my = parseFloat(el.style.getPropertyValue("--my")) || 0;
        const dx = x - (r.left + r.width / 2 - mx);
        const dy = y - (r.top + r.height / 2 - my);
        const inside = Math.abs(dx) < r.width / 2 + REACH && Math.abs(dy) < r.height / 2 + REACH;
        if (!inside) return release(el);
        const clamp = (v: number) => Math.max(-MAX_SHIFT, Math.min(MAX_SHIFT, v * PULL));
        el.style.setProperty("--mx", clamp(dx).toFixed(1) + "px");
        el.style.setProperty("--my", clamp(dy).toFixed(1) + "px");
      });
    };
    const move = (e: PointerEvent) => {
      x = e.clientX; y = e.clientY;
      if (!frame) frame = requestAnimationFrame(update);
    };
    const leave = () => magnets().forEach(release);

    box.addEventListener("pointermove", move, { passive: true });
    box.addEventListener("pointerleave", leave);
    window.addEventListener("scroll", leave, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      box.removeEventListener("pointermove", move);
      box.removeEventListener("pointerleave", leave);
      window.removeEventListener("scroll", leave);
      leave();
    };
  }, [root]);
}
