"use client";

import { useEffect } from "react";

const COUNT = 16;
/** 우주 화면과 밝은 화면 어디에서나 보이는 별빛 */
const COLORS = ["#6f9dff", "#2ecbe4", "#ffbb3d", "#b57bff"];
/** 네 갈래로 반짝이는 별 */
const STAR = "polygon(50% 0,60% 40%,100% 50%,60% 60%,50% 100%,40% 60%,0 50%,40% 40%)";

function burst(at: Element) {
  const box = at.getBoundingClientRect();
  const x = box.left + box.width / 2, y = box.top + box.height / 2;
  const reach = Math.min(box.width, box.height) / 2;
  const sky = document.createElement("div");
  sky.setAttribute("aria-hidden", "true");
  sky.style.cssText = `position:fixed;left:${x}px;top:${y}px;width:0;height:0;z-index:2147483000;pointer-events:none`;
  for (let i = 0; i < COUNT; i++) {
    const angle = (i + Math.random() * .7) / COUNT * Math.PI * 2;
    const far = reach + 14 + Math.random() * 40;
    const size = i % 4 ? 3 + Math.random() * 3 : 13 + Math.random() * 6;
    const color = COLORS[(i + (i >> 2)) % COLORS.length];
    const star = document.createElement("i");
    star.style.cssText = `position:absolute;left:${-size / 2}px;top:${-size / 2}px;width:${size}px;height:${size}px;background:${color};`
      + (i % 4 ? `border-radius:50%;box-shadow:0 0 7px ${color}` : `clip-path:${STAR}`);
    const go = (d: number, scale: number) => `translate(${Math.cos(angle) * d}px,${Math.sin(angle) * d}px) scale(${scale}) rotate(${d * 2}deg)`;
    star.animate([
      { transform: go(reach * .7, .3), opacity: 0, easing: "cubic-bezier(.1,.7,.4,1)" },
      { transform: go(reach + (far - reach) * .8, 1), opacity: 1, offset: .4 },
      { transform: go(far, 0), opacity: 0 },
    ], { duration: 560 + Math.random() * 340, fill: "both" });
    sky.append(star);
  }
  document.body.append(sky);
  window.setTimeout(() => sky.remove(), 920);
}

/**
 * 누르는 순간의 우주 한 조각: data-star 를 단 버튼이나 토글을 누르면 그 자리에서 별 몇 개가 튄다.
 * 누른 일(이동 · 펼치기)을 늦추지 않고, 움직임 줄이기 설정에서는 아무것도 하지 않는다.
 */
export function Stardust() {
  useEffect(() => {
    const click = (e: MouseEvent) => {
      const host = (e.target as Element | null)?.closest?.("a,button,summary");
      const at = host?.matches("[data-star]") ? host : host?.querySelector("[data-star]");
      if (at && !matchMedia("(prefers-reduced-motion: reduce)").matches) burst(at);
    };
    document.addEventListener("click", click, true);
    return () => document.removeEventListener("click", click, true);
  }, []);
  return null;
}
