import type { ReactNode } from "react";
import { Here } from "./Here";
import { noticePath } from "./names";
import r from "./rows.module.css";

/** 공고 한 줄. PC의 목록과 휴대폰의 펼친 목록이 함께 쓴다. 누르면 내용(children)이 바로 아래에 이어진다 */
export function GrantRow({ id, notice, title, mark, get, left, place, distance, who, views, on, press, point, heart, children }: {
  id: string; notice: string | number; title: string; /** 지원 종류의 그림 */ mark: string; get: string; /** 마감. " · " 뒤는 아래에 작게 */ left: string; place: string; distance?: string | false;
  who: string; views?: ReactNode; on: boolean; press: (row: HTMLElement) => void; point?: (on: boolean) => void; heart: ReactNode; children?: ReactNode;
}) {
  const [word, more] = left.split(" · ");
  return <li className={r.row} data-id={id} data-on={on || undefined} onPointerEnter={point && (() => point(true))} onPointerLeave={point && (() => point(false))}>
    <div className={r.face}>
      <span className={r.mark}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={mark}/></svg></span>
      <div className={r.words}>
        <h4><Here role="button" aria-expanded={on} href={noticePath(notice)} act={e => press(e.currentTarget.closest("li")!)}>{title}</Here></h4>
        <p className={r.get}>{get}</p>
        <p className={r.at}><b>{place}</b>{distance && <i>{distance}</i>}<span>{who}</span>{views}</p>
      </div>
      <p className={r.left} data-soon={/^오늘|^D-[0-7]$/.test(word) || undefined}><b>{word}</b>{more && <small>{more}</small>}</p>
      {heart}
    </div>
    {on && <div className={r.inside}>{children}</div>}
  </li>;
}
