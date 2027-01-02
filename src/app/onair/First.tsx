import type { ReactNode } from "react";
import type { Board } from "./InvestorBoard";
import g from "./grants.module.css";
import f from "./first.module.css";
import w from "./rows.module.css";

/** 화면이 자료를 받기 전에 서버가 먼저 보내는 목록. 기다리는 사람과, 화면을 실행하지 않는 검색 로봇과 AI가 같은 내용을 읽는다 */
export type First = { [board in Board]?: { list: ReactNode; /** 유형별 곳 수 */ counts?: Record<string, number> } };
export type FirstRow = { id: string; href: string; title: string; get?: string; place: string; who: string; badge?: string; /** 펼쳐 둔 내용 */ inside?: ReactNode };

export function FirstList({ label, rows, violet, tabs, at = 0, rest }: {
  label: string; rows: FirstRow[]; violet?: boolean; tabs?: [name: string, count: string][]; /** 고른 탭 */ at?: number;
  /** 줄로 놓지 않은 나머지: 지역마다 이름만 */ rest?: { title: string; groups: [place: string, names: string[]][] };
}) {
  return <section className={w.panel + " " + f.first} data-violet={violet || undefined} aria-label={label}>
    {tabs && <div className={w.tabs}>{tabs.map(([name, count], i) => <button key={name} type="button" aria-pressed={i === at}>{name}<b>{count}</b></button>)}</div>}
    <ul className={w.rows}>{rows.map(r => <li key={r.id} className={w.row} data-on={r.inside ? "" : undefined}><div className={w.face}>
      <span className={w.mark} aria-hidden="true"/>
      <div className={w.words}>
        <h4><a href={r.href}>{r.title}</a></h4>
        {r.get && <p className={w.get}>{r.get}</p>}
        <p className={w.at}><b>{r.place}</b><span>{r.who}</span></p>
      </div>
      {r.badge && <p className={w.left} data-tone="live"><b>{r.badge}</b></p>}
    </div>{r.inside && <div className={w.inside}>{r.inside}</div>}</li>)}</ul>
    {rest && <div className={f.rest}><h4>{rest.title}</h4>{rest.groups.map(([place, names]) => <p key={place}><b>{place} {names.length}곳</b> {names.join(", ")}</p>)}</div>}
  </section>;
}

/** 지도가 올 자리를 비워 둔 두 칸 */
export const FirstSplit = ({ children }: { children: ReactNode }) => <div className={g.split + " " + f.split}>
  <div className={g.pane + " " + f.map} aria-hidden="true"/><div className={g.body}>{children}</div>
</div>;
