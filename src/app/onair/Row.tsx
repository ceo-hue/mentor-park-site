import { useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import { Here } from "./Here";
import r from "./rows.module.css";

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** 지도 옆 목록의 한 줄. PC의 목록과 휴대폰의 펼친 목록이 함께 쓴다. 누르면 내용(children)이 바로 아래에 이어진다 */
export function Row({ id, href, title, mark, get, badge, more, tone, place, distance, who, views, on, press, point, heart, children }: {
  id: string; href: string; title: string; /** 종류의 그림 */ mark: string; /** 받는 것 */ get: string;
  /** 오른쪽의 상태. more는 그 아래에 작게 */ badge?: string; more?: string; tone?: "soon" | "live"; place: string; distance?: string | false;
  who: string; views?: ReactNode; on: boolean; press: (row: HTMLElement) => void; point?: (on: boolean) => void; heart?: ReactNode; children?: ReactNode;
}) {
  return <li className={r.row} data-id={id} data-on={on || undefined} onPointerEnter={point && (() => point(true))} onPointerLeave={point && (() => point(false))}>
    <div className={r.face}>
      <span className={r.mark}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={mark}/></svg></span>
      <div className={r.words}>
        <h4><Here role="button" aria-expanded={on} href={href} rel={href.startsWith("/") ? undefined : "noopener noreferrer"} act={e => press(e.currentTarget.closest("li")!)}>{title}</Here></h4>
        {get && <p className={r.get}>{get}</p>}
        <p className={r.at}><b>{place}</b>{distance && <i>{distance}</i>}<span>{who}</span>{views}</p>
      </div>
      {badge && <p className={r.left} data-tone={tone}><b>{badge}</b>{more && <small>{more}</small>}</p>}
      {heart}
    </div>
    {on && <div className={r.inside}>{children}</div>}
  </li>;
}

/**
 * PC 에서 줄을 펼치고 접을 때 누른 줄을 보던 자리에 둔다. 위의 줄이 접혀도 밀리지 않는다.
 * 지도나 주소로 연 줄은 화면 위로 데려온다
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
      const { top, bottom } = card.getBoundingClientRect(), edge = parseFloat(getComputedStyle(card).scrollMarginTop);
      const up = Math.min(bottom + 80 - innerHeight, top - edge);
      if (up > 0) window.scrollBy({ top: up, behavior: calm() ? "instant" : "smooth" });
    } else card.scrollIntoView({ block: "start", behavior: "instant" });
  }, [body, chosen, live]);
  return (id: string, card: HTMLElement) => { held.current = { id, top: card.getBoundingClientRect().top }; };
}
