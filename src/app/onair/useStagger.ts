"use client";

import { useEffect, type RefObject } from "react";

/** 한 번에 화면에 들어온 카드끼리 이 간격으로 차례차례 떠오른다. */
const STEP_MS = 70;
/** 한 묶음이 아무리 많아도 마지막 카드가 이만큼 넘게 기다리지 않는다. */
const MAX_DELAY_MS = 350;

/** 옆으로 넘기는 줄의 바로 다음 카드 */
const beside = (el: HTMLElement) => {
  const row = el.parentElement;
  return row && row.scrollWidth > row.clientWidth + 1 ? el.nextElementSibling as HTMLElement | null : null;
};

/**
 * 광장 카드가 화면에 들어올 때 하나씩 떠오르게 한다 (스태거드 스크롤).
 * 루트에 data-reveal을 달아 CSS가 아직 안 보인 카드만 숨기게 하고,
 * 화면에 들어온 카드에는 data-shown과 지연 시간을 준다.
 * 움직임 줄이기 설정이거나 브라우저가 지원하지 않으면 아무것도 하지 않아 카드가 그대로 보인다.
 */
export function useStagger(root: RefObject<HTMLElement | null>, selector: string) {
  useEffect(() => {
    const box = root.current;
    if (!box || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const seen = new WeakSet<Element>();
    const io = new IntersectionObserver(entries => {
      const arriving = entries.filter(e => e.isIntersecting).map(e => e.target as HTMLElement);
      arriving
        .sort((a, b) => {
          const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
          return ra.top - rb.top || ra.left - rb.left;
        })
        // 옆으로 넘기는 줄에서는 살짝 걸친 다음 카드도 함께 떠오른다. 걸친 만큼만으로는 문턱을 못 넘는다.
        .flatMap(el => { io.unobserve(el); return [el, beside(el)]; })
        .filter((el, i, all): el is HTMLElement => !!el && !el.hasAttribute("data-shown") && all.indexOf(el) === i)
        .forEach((el, i) => {
          el.style.setProperty("--reveal-delay", Math.min(i * STEP_MS, MAX_DELAY_MS) + "ms");
          el.setAttribute("data-shown", "");
        });
    }, { rootMargin: "0px 0px -6% 0px", threshold: 0.08 });

    const watch = () => box.querySelectorAll(selector).forEach(el => {
      if (seen.has(el)) return;
      seen.add(el);
      io.observe(el);
    });
    watch();
    box.setAttribute("data-reveal", "");

    // 탭을 바꾸거나 '더 보기'로 새 카드가 생기면 그 카드도 지켜본다.
    const mo = new MutationObserver(watch);
    mo.observe(box, { childList: true, subtree: true });

    return () => {
      io.disconnect();
      mo.disconnect();
      box.removeAttribute("data-reveal");
      box.querySelectorAll("[data-shown]").forEach(el => el.removeAttribute("data-shown"));
    };
  }, [root, selector]);
}
