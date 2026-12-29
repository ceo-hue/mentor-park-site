"use client";

import { useEffect } from "react";

/** 광장의 오른쪽 칸 안에서 볼 때: 바로 가기는 그 자리에서 움직이고, 다른 화면은 새 탭으로 연다 */
export function InPlaza() {
  useEffect(() => {
    const root = document.documentElement;
    root.style.overscrollBehavior = "contain";
    const click = (e: MouseEvent) => {
      const link = (e.target as Element | null)?.closest?.<HTMLAnchorElement>("a[href]");
      const href = link?.getAttribute("href");
      if (!link || !href) return;
      if (href.startsWith("#")) {
        // 주소를 바꾸면 광장의 뒤로 가기에 한 칸씩 쌓인다
        e.preventDefault();
        const spot = document.getElementById(decodeURIComponent(href.slice(1)));
        // scrollIntoView는 바깥 광장까지 움직인다. 이 칸만 움직인다
        if (spot) window.scrollTo({ top: spot.getBoundingClientRect().top + scrollY - parseFloat(getComputedStyle(spot).scrollMarginTop), behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" });
      } else if (link.protocol.startsWith("http") && !link.hasAttribute("download")) { link.target = "_blank"; link.rel = "noopener"; }
    };
    window.addEventListener("click", click, true);
    return () => window.removeEventListener("click", click, true);
  }, []);
  return null;
}
