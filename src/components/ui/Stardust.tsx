"use client";

import { useEffect } from "react";
import { burst, moonrise, ripple, starBirth } from "./toggles/effects";

const effects = { wave: ripple, moon: moonrise };

/** 관심 하트는 저장이 끝나 실제로 켜졌을 때만 터진다 (로그인이 필요하거나 실패하면 조용하다) */
function whenLiked(button: HTMLElement) {
  const watch = new MutationObserver(() => {
    if (button.getAttribute("aria-pressed") !== "true") return;
    stop();
    starBirth(button.querySelector<HTMLElement>("[data-heart]") ?? button);
  });
  const stop = () => { watch.disconnect(); window.clearTimeout(late); };
  const late = window.setTimeout(stop, 5000);
  watch.observe(button, { attributes: true, attributeFilter: ["aria-pressed"] });
}

/**
 * 누르는 순간의 우주 한 조각. 누른 일(이동 · 펼치기)을 늦추지 않고, 움직임 줄이기 설정에서는 아무것도 하지 않는다.
 * - data-star: 큰 버튼의 행성. 누르면 그 자리에서 별 몇 개가 튄다.
 * - data-fx: 토글이나 토글 묶음에 단다. 켤 때만 나타나고 끌 때는 조용하다.
 *   "star" 관심 하트(새 별) · "wave" 고르기(공명) · "moon" 날짜와 시간(차오르는 달)
 * 관리 화면(data-quiet)은 짧고 옅게. 하나를 고르는 버튼은 표시가 없어도 "wave"이고, 위성이나 별자리가 있는 묶음과 "none"은 조용하다.
 */
export function Stardust() {
  useEffect(() => {
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    const click = (e: MouseEvent) => {
      const host = (e.target as Element | null)?.closest?.<HTMLElement>("a,button,summary");
      if (!host || still.matches) return;
      const star = host.matches("[data-star]") ? host : host.querySelector("[data-star]");
      if (star) burst(star);
      const quiet = !!host.closest("[data-quiet]");
      const kind = host.closest<HTMLElement>("[data-fx]")?.dataset.fx
        ?? (quiet && host.matches("[aria-pressed],[role=radio]") && !host.parentElement?.querySelector(":scope > [data-own]") ? "wave" : undefined);
      if (!kind || [host.ariaPressed, host.ariaChecked, host.ariaExpanded].includes("true")) return;
      if (kind === "star") whenLiked(host);
      else effects[kind as keyof typeof effects]?.(host, quiet);
    };
    // 라디오와 체크박스는 키보드로 골라도 change 가 온다
    const change = (e: Event) => {
      const input = e.target as HTMLInputElement;
      const label = input.checked && !still.matches ? input.closest("label") : null;
      const kind = label?.closest<HTMLElement>("[data-fx]")?.dataset.fx;
      if (label && kind) effects[kind as keyof typeof effects]?.(label, !!label.closest("[data-quiet]"));
    };
    document.addEventListener("click", click, true);
    document.addEventListener("change", change, true);
    return () => {
      document.removeEventListener("click", click, true);
      document.removeEventListener("change", change, true);
    };
  }, []);
  return null;
}
