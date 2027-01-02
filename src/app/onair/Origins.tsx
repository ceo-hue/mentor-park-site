"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { originInfo, origins, type Origin } from "./origin-list";
import o from "./origins.module.css";
import w from "./rows.module.css";

/**
 * 공고의 출처. 누르면 그 기관의 누리집이 열린다. 한 기관의 탭을 고르면 그곳만 적는다.
 * 기관 로고는 쓰지 않는다. 허락이 따로 필요하고, 기관이 이 사이트를 후원하는 것처럼 보일 수 있다
 */
export function Sources({ value }: { value: Origin | "all" }) {
  const one = value !== "all" && originInfo(value), list = one ? [one] : value === "all" ? origins : [];
  if (!list.length) return null;
  return <p className={o.sources}>
    <Shield/>
    {list.map(x => <a key={x.id} href={x.url} target="_blank" rel="noreferrer" aria-label={`${x.by || x.title} 누리집 (새 창)`}>{one ? x.title + (x.by && `(${x.by})`) : x.name}</a>)}
    <b>온에어플래닛 정리</b>
  </p>;
}

/** 목록을 바꾸는 탭. 목록 위에 길게 놓는다 */
export function WideTabs<T extends string>({ label, tabs, value, onChange, bare }: { /** 다른 판 안에 놓을 때 */ bare?: boolean; label: string; tabs: { id: T; label: string; /** 아직 모르면 비운다 */ count?: number }[]; value: T; onChange: (next: T) => void }) {
  const box = useRef<HTMLDivElement>(null);
  // 휴대폰에서는 탭이 옆으로 이어진다. 고른 탭이 가운데 오게 한다
  useEffect(() => {
    const el = box.current, on = el?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (el && on) el.scrollTo({ left: on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2, behavior: "smooth" });
  }, [value]);
  return <div ref={box} className={w.tabs + " " + o.tabs} role="group" aria-label={label} data-bare={bare || undefined}>
    {tabs.map(t => <button key={t.id} type="button" aria-pressed={value === t.id} disabled={t.count === 0 && value !== t.id} onClick={() => onChange(t.id)}>{t.label}{t.count !== undefined && <b>{t.count}</b>}</button>)}
  </div>;
}

/** 방패 표시와 "출처" */
export const Shield = () => <span><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 1.8 16.6 4v5.2c0 4.1-2.7 7.2-6.6 9-3.9-1.8-6.6-4.9-6.6-9V4z"/><path d="m6.9 9.9 2.2 2.2 4.1-4.4"/></svg>출처</span>;

/** 고르기 한 줄: 왼쪽은 탭, 오른쪽은 지역과 조건. 휴대폰에서는 두 줄 */
export const GrantBar = ({ head, violet, line, children }: { /** 고를 것이 적어 휴대폰에서도 한 줄 */ line?: boolean; /** 탭 자리에 놓는 것 */ head: ReactNode; violet?: boolean; children?: ReactNode }) =>
  <div className={o.bar} data-violet={violet || undefined} data-line={line || undefined}><div className={o.from}>{head}</div>{children && <div className={o.picks}>{children}</div>}</div>;

/** 공고를 받아 온 기관별 탭. 맨 앞은 모두 모은 것 */
export function OriginTabs({ options, ...rest }: { bare?: boolean; options: Map<Origin, number>; value: Origin | "all"; onChange: (next: Origin | "all") => void }) {
  return <WideTabs<Origin | "all"> {...rest} label="공고를 받아 온 기관" tabs={[{ id: "all", label: "전체", count: [...options.values()].reduce((sum, n) => sum + n, 0) },
    ...[...origins, { id: "other" as const, name: "그 외" }].filter(x => options.has(x.id)).map(x => ({ id: x.id, label: x.name, count: options.get(x.id)! }))]}/>;
}
