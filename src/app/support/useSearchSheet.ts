import { useEffect, useRef, useState, type RefObject } from "react";

/** Keep continuous motion in CSS. Only notify React when a control or the
 * visibility of the fixed scene actually changes. Use the real sheet edge
 * because svh and innerHeight diverge when a phone's toolbar collapses. */
export function useSearchSheet(page: RefObject<HTMLElement | null>, head: RefObject<HTMLElement | null>, ratio: number) {
  const edge = useRef<HTMLDivElement>(null);
  const [state, setState] = useState({ showBack: false, covered: false });

  useEffect(() => {
    const root = page.current!, header = head.current!, sheet = edge.current!;
    const mobile = matchMedia("(max-width: 900px)");
    let frame = 0, previous = -1, headerHeight = -1;
    const measure = () => {
      frame = 0;
      const height = header.getBoundingClientRect().height;
      const value = mobile.matches ? Math.max(0, Math.min(1, scrollY / Math.max(1, innerHeight * ratio - height))) : 0;
      const covered = mobile.matches && sheet.getBoundingClientRect().top <= height;
      if (headerHeight !== height) {
        headerHeight = height;
        root.style.setProperty("--head", height + "px");
      }
      if (previous !== value) {
        previous = value;
        root.style.setProperty("--rise", String(value));
      }
      const showBack = value > .6;
      setState(old => old.showBack === showBack && old.covered === covered ? old : { showBack, covered });
    };
    const soon = () => { if (!frame) frame = requestAnimationFrame(measure); };
    const observer = new ResizeObserver(soon);
    observer.observe(header);
    observer.observe(document.documentElement);
    observer.observe(sheet);
    addEventListener("scroll", soon, { passive: true });
    addEventListener("resize", soon);
    soon();
    return () => {
      observer.disconnect();
      removeEventListener("scroll", soon);
      removeEventListener("resize", soon);
      cancelAnimationFrame(frame);
    };
  }, [page, head, ratio]);

  return { edge, ...state };
}
