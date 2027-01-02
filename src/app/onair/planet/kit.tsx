"use client";

import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState, type ComponentProps, type FormEvent, type ReactNode } from "react";
import type { Plaza } from "@/lib/site/onair";
import { Views } from "@/components/Views";
import { Here as Anchor } from "../Here";
import type { Item } from "../directory";
import type { Tale } from "../talk-examples";
import type { Talk } from "../useTalk";
import type { FirmRow } from "../firm-rows";
import type { Offer } from "../../support/investors/offers";
import s from "./planet.module.css";

/** 샘플의 부품: 그림 글자, 첫 장면, 이름 줄, 검색, 고르기, 저장 */
const shapes = {
  lens: "M10.5 3a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15M16 16l5 5", save: "M5 21V5q0-2 2-2h10q2 0 2 2v16l-7-4.7z", right: "m9 5 7 7-7 7",
  arrow: "M4 12h16m-7-7 7 7-7 7", cross: "M5 5l14 14M5 19 19 5", menu: "M3 8h18M3 16h18", person: "M12 3a5 5 0 1 0 0 10 5 5 0 0 0 0-10M3 22a9 7 0 0 1 18 0",
  aim: "M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14M12 1v4M12 19v4M1 12h4M19 12h4", map: "m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15",
} as const;
export const Glyph = ({ name }: { name: keyof typeof shapes }) => <svg className={s.icon} viewBox="0 0 24 24" aria-hidden="true"><path d={shapes[name]}/></svg>;

export type Spot = "home" | "support" | "invest" | "space" | "event" | "talk" | "mentor" | "mine";
export const names: Record<Spot, string> = { home: "광장", support: "정부지원사업", invest: "투자사", space: "창업 공간", event: "프로그램", talk: "커뮤니티", mentor: "멘토링", mine: "저장 목록" };
export const arts = { support: "support-search", invest: "invest", space: "office", event: "calendar", talk: "community", mentor: "mentoring" } as const;
export const hrefs: Record<Spot, string> = { home: "/", support: "/?tab=support", invest: "/?tab=support&group=investors", space: "/?tab=support&group=spaces", event: "/?tab=event", talk: "/?tab=talk", mentor: "/?tab=mentor", mine: "/?tab=saved" };

/** 광장 안의 주소("/", "/?tab=…")를 이 디자인이 놓인 주소로. 사이트 관리의 시안에서도 그 안에서 움직인다 */
export function useAt() { const base = usePathname(); return (href: string) => href === "/" || href.startsWith("/?") ? base + href.slice(1) : href; }
export function Here({ href, ...rest }: ComponentProps<typeof Anchor>) { return <Anchor href={useAt()(href)} {...rest}/>; }

/** 창에 띄우는 것 */
export type Shown = { of: "notice" | "event"; item: Item } | { of: "mentor"; slug: string } | { of: "post"; id: string } | { of: "firm"; row: FirmRow } | { of: "offer"; offer: Offer; row?: FirmRow } | { of: "find"; query: string } | { of: "login" };
type Kit = {
  data: Plaza; minute: string; go: (spot: Spot, query?: string) => void; show: (next: Shown) => void;
  liked: string[]; dated: string[]; save: (id: string, kind?: "liked" | "schedule") => void; ready: boolean;
  talk: Talk; compose: (board?: number, tale?: Tale) => void; allowed: () => boolean;
  lists: { support: Item[]; events: Item[]; past: Item[] };
};
export const Planet = createContext<Kit>(null!);
export const useKit = () => useContext(Planet);

export function Hero({ of, title, children }: { of: keyof typeof arts; title: [string, string]; children: ReactNode }) {
  return <section className={s.sub} data-of={of}><div className={s.wrap}>
    <div className={s.copy}><h1>{title[0]} <br/>{title[1]}</h1>{children}</div>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={`/planet/${arts[of]}.webp`} alt=""/>
  </div></section>;
}

/** 메뉴 이름이 늘 위에 남는 줄 */
export function Local({ of, children }: { of: Spot; children?: ReactNode }) {
  return <nav className={s.local} aria-label={names[of]}><div className={s.wrap + " " + s.bar}>
    <button type="button" className={s.title} onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>{names[of]}</button>{children}
  </div></nav>;
}
export const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });

/** 누르면 찾는 큰 검색창. typing 을 주면 적는 대로 거른다 */
export function Search({ label, value, typing, done, bare, autoFocus }: { label: string; value?: string; typing?: (text: string) => void; done?: (text: string) => void; bare?: boolean; autoFocus?: boolean }) {
  const submit = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const text = String(new FormData(e.currentTarget).get("q")); typing?.(text); done?.(text); };
  return <form role="search" className={s.explore} onSubmit={submit}>
    <Glyph name="lens"/>
    <input name="q" type="search" aria-label={label} placeholder={label} maxLength={100} autoComplete="off" autoFocus={autoFocus} {...typing ? { value: value ?? "", onChange: e => typing(e.target.value) } : { defaultValue: value }}/>
    {!bare && <button className={s.pill} aria-label="검색"><Glyph name="arrow"/></button>}
  </form>;
}
export const Quick = ({ words, pick, lead = true }: { words: string[]; pick: (word: string) => void; lead?: boolean }) =>
  <div className={s.quick}>{lead && <span>추천 검색어</span>}{words.map(w => <button key={w} type="button" onClick={() => pick(w)}>{w}</button>)}</div>;

type Option<T extends string> = { id: T; label: string; count?: number };
export function Choice<T extends string>({ label, first, options, value, onChange }: { label: string; /** 고르지 않았을 때의 말 */ first: string; options: readonly Option<T>[]; value: T; onChange: (next: T) => void }) {
  return <select aria-label={label} value={value} data-on={value !== options[0].id || undefined} onChange={e => onChange(e.target.value as T)}>
    {options.map((o, i) => <option key={o.id} value={o.id}>{i ? o.label + (o.count === undefined ? "" : ` (${o.count})`) : first}</option>)}
  </select>;
}
export function Segments<T extends string>({ label, options, value, onChange }: { label: string; options: readonly Option<T>[]; value: T; onChange: (next: T) => void }) {
  return <div className={s.segments} role="group" aria-label={label}>{options.map(o => <button key={o.id} type="button" aria-pressed={value === o.id} disabled={o.count === 0 && value !== o.id} onClick={() => onChange(o.id)}>{o.label}{o.count !== undefined && <b>{o.count}</b>}</button>)}</div>;
}

/** 책갈피. 지금의 관심 저장과 같은 곳에 담긴다 */
export function Book({ id, title, wide }: { id: string; title: string; wide?: boolean }) {
  const { liked, save, ready } = useKit(), on = liked.includes(id);
  // 글과 창업 공간은 아직 저장 목록에 담을 수 없다
  if (!/^(support|mentor|investor|event):/.test(id)) return null;
  return <button type="button" className={s.book + (wide ? " " + s.wideBook : "")} data-fx="none" aria-label={title + " 저장"} aria-pressed={on} disabled={!ready} onClick={() => save(id)}><Glyph name="save"/>{wide && <span>{on ? "저장됨" : "저장"}</span>}</button>;
}

export function Pages({ page, total, turn }: { page: number; total: number; turn: (next: number) => void }) {
  if (total < 2) return null;
  return <div className={s.pages}>
    <button type="button" className={s.circle + " " + s.back} aria-label="이전 쪽" disabled={!page} onClick={() => turn(page - 1)}><Glyph name="right"/></button>
    <span>{page + 1} / {total}</span>
    <button type="button" className={s.circle} aria-label="다음 쪽" disabled={page + 1 >= total} onClick={() => turn(page + 1)}><Glyph name="right"/></button>
  </div>;
}
export const Empty = ({ art = "empty-search", title = "조건에 맞는 결과가 없습니다", children }: { art?: string; title?: string; children?: ReactNode }) => <div className={s.empty}>
  {/* eslint-disable-next-line @next/next/no-img-element */}
  <img src={`/planet/${art}.webp`} alt=""/><h3>{title}</h3>{children}</div>;

/** 눌러서 창을 띄우는 링크. 새 탭으로도 열 수 있다 */
export const Open = ({ className = "", ...rest }: ComponentProps<typeof Here>) => <Here className={s.open + " " + className} {...rest}/>;
export const Seen = ({ id, before = "" }: { id: string; before?: string }) => <Views item={id} before={before}/>;

/** 접었다 펼치는 줄. 옆의 지도가 그 자리를 짚는다 */
export function Line({ id, href, state, live, date, title, get, small, on, press, point, children }: { id: string; href: string; state: ReactNode; live?: boolean; date?: ReactNode; title: string; get?: string; small: ReactNode; on: boolean; press: () => void; point?: (on: boolean) => void; children: ReactNode }) {
  const box = useRef<HTMLLIElement>(null);
  const was = useRef(on);
  useEffect(() => { if (on && !was.current) box.current?.scrollIntoView({ block: "nearest", behavior: "instant" }); was.current = on; }, [on]);
  return <li ref={box} style={{ scrollMarginTop: 60 }} data-row={id} onPointerEnter={e => { if (e.pointerType === "mouse") point?.(true); }} onPointerLeave={() => point?.(false)}>
    <div className={s.row}>
      <Open href={href} act={press} aria-expanded={on}>
        <span className={s.line}><b data-live={live || undefined}>{state}</b><span>{date}</span></span>
        <strong>{title}</strong>{get && <span className={s.get}>{get}</span>}<span className={s.small}>{small}</span>
      </Open>
      <Book id={id} title={title}/>
    </div>
    {on && <div className={s.fold}>{children}</div>}
  </li>;
}

/** 쪽을 바꾸면 목록의 처음으로 */
export function usePaged<T>(rows: T[], size: number, key: string) {
  const [at, setAt] = useState({ key, page: 0 });
  const total = Math.ceil(rows.length / size), page = at.key === key ? Math.min(at.page, Math.max(0, total - 1)) : 0;
  return { page, total, shown: rows.slice(page * size, (page + 1) * size), turn: (next: number) => { setAt({ key, page: next }); jump("listing"); } };
}
