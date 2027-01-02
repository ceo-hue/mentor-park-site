import { useLayoutEffect, useRef, type RefObject } from "react";

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * PC 에서 줄을 펼치고 접을 때 누른 줄을 보던 자리에 둔다. 위의 줄이 접혀도 밀리지 않는다.
 * 주소로 연 줄은 화면 위로 데려온다
 */
export function useHeld(body: RefObject<HTMLElement | null>, chosen?: string, live = true) {
  const held = useRef<{ id: string; top: number }>(undefined);
  useLayoutEffect(() => {
    if (!live) return;
    const was = held.current, id = was?.id ?? chosen;
    held.current = undefined;
    const card = id && body.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`);
    if (!card) return;
    if (was) {
      window.scrollBy({ top: card.getBoundingClientRect().top - was.top, behavior: "instant" });
      if (chosen !== id) return;
      // 펼친 내용이 화면 아래로 넘치면 그만큼 올린다. 제목은 늘 보이게 둔다
      const { top } = card.getBoundingClientRect(), { bottom } = (body.current!.querySelector("[data-opened]") ?? card).getBoundingClientRect(), edge = parseFloat(getComputedStyle(card).scrollMarginTop);
      const up = Math.min(bottom + 80 - innerHeight, top - edge);
      if (up > 0) window.scrollBy({ top: up, behavior: calm() ? "instant" : "smooth" });
    } else card.scrollIntoView({ block: "start", behavior: "instant" });
  }, [body, chosen, live]);
  return (id: string, card: HTMLElement) => { held.current = { id, top: card.getBoundingClientRect().top }; };
}
