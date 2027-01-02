"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import type { Benefit } from "./benefits";
import { Here } from "./Here";
import { Icon } from "./Icon";
import c from "./sections.module.css";
import k from "./shelf.module.css";
import w from "./rows.module.css";
import { useHeld } from "./useHeld";

/** 카드에 적는 것. 서버의 첫 목록과 화면이 같이 쓴다 */
export type Face = {
  href: string; title: string; /** 카드의 색 */ type: Benefit; /** 왼쪽 위의 그림과 이름 */ mark: string; kind: string;
  badge?: string; tone?: "soon" | "live"; /** 받는 것 */ get: string; place: string; distance?: string; who: string; /** 이름을 두 줄까지만 */ short?: boolean;
};

/** 카드 한 장. 홈의 지원사업 카드와 같은 은하수 머리를 작게 쓴다. press가 없으면 그 주소로 간다 */
export function Card({ id, href, title, type, mark, kind, badge, tone, get, place, distance, who, short, views, on, press, heart }: Face & {
  id: string; views?: ReactNode; on?: boolean; press?: (card: HTMLElement) => void; heart?: ReactNode;
}) {
  const link = { className: c.openNotice, href, rel: href.startsWith("/") ? undefined : "noopener noreferrer", children: title };
  return <article className={c.grant + " " + k.card} data-type={type} data-id={id} data-on={on || undefined} data-heart={heart ? "" : undefined} data-short={short || undefined}>
    <div className={c.read}>
      <div className={c.sky}>
        <div className={c.topline}><strong><svg viewBox="0 0 24 24" aria-hidden="true"><path d={mark}/></svg>{kind}</strong>{badge && <span data-tone={tone}>{badge}</span>}</div>
        <h4>{press ? <Here role="button" aria-expanded={!!on} {...link} act={e => press(e.currentTarget.closest("article")!)}/> : <a {...link}/>}</h4>
      </div>
      {get && <p className={k.get}>{get}</p>}
      <footer>{place && <span>{place}</span>}{who && <span data-who>{who}</span>}{distance && <i>{distance}</i>}{views}</footer>
    </div>
    {heart}
  </article>;
}

/** 누른 카드의 내용. 카드 줄 바로 아래에 전체 폭으로 펼친다 */
export function Opened({ id, title, note, heart, close, children }: { heart?: ReactNode; /** 카드 없이 혼자 놓일 때 */ id?: string; title: string; note?: string; close?: () => void; children: ReactNode }) {
  return <section className={k.opened} data-opened data-id={id} aria-label={title}>
    <header><div><h4>{title}</h4>{note && <p>{note}</p>}</div>{heart}{close && <button type="button" aria-label="닫기" onClick={close}><Icon name="close"/></button>}</header>
    {children}
  </section>;
}

type Cards = { id: string; card: ReactNode }[];
/** 갈래 하나: 제목 아래에 카드가 옆으로 이어진다. flat이면 그 갈래만 모두 펼쳐 놓는다 */
export function Shelf({ id, name, by, count, unit = "건", cards, chosen, opened, turn = "", link, flat, pinned, pin, moved = "", note }: {
  id: string; name: string; /** 제목 옆의 작은 설명 */ by?: string; /** 아직 모르면 비운다 */ count?: number; unit?: string; cards: Cards;
  chosen?: string; /** 펼친 내용 */ opened?: ReactNode; /** 바뀌면 첫 카드부터 다시 보인다 */ turn?: string;
  link?: { text: string; act: () => void }; flat?: boolean;
  /** 핀을 꽂았는지 */ pinned?: boolean; pin?: (button: HTMLElement) => void; /** 줄의 차례가 바뀌면 달라진다 */ moved?: string;
  /** 카드 대신 놓는 말 */ note?: ReactNode;
}) {
  const rail = useRef<HTMLDivElement>(null), seen = useRef(false), at = useRef(0);
  const [more, setMore] = useState({ prev: false, next: false });
  const mine = cards.some(c => c.id === chosen) ? chosen : undefined;
  useEffect(() => {
    const el = rail.current;
    if (!el || flat) return;
    const look = () => {
      at.current = el.scrollLeft;
      const prev = el.scrollLeft > 4, next = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
      setMore(was => was.prev === prev && was.next === next ? was : { prev, next });
    };
    const size = new ResizeObserver(look);
    size.observe(el);
    el.addEventListener("scroll", look, { passive: true });
    return () => { size.disconnect(); el.removeEventListener("scroll", look); };
  }, [flat, cards.length]);
  // 줄이 옮겨지면 브라우저가 넘긴 자리를 잊는다. 보던 카드로 되돌린다
  useLayoutEffect(() => { rail.current?.scrollTo({ left: at.current, behavior: "instant" }); }, [moved]);
  useLayoutEffect(() => { at.current = 0; rail.current?.scrollTo({ left: 0, behavior: "instant" }); }, [turn]);
  // 펼친 카드가 옆에 걸쳐 있으면 다 보이게 넘긴다
  useLayoutEffect(() => {
    const el = rail.current, card = mine && el?.querySelector<HTMLElement>(`[data-id="${CSS.escape(mine)}"]`), first = !seen.current;
    seen.current = true;
    if (!el || !card || flat) return;
    const a = card.getBoundingClientRect(), b = el.getBoundingClientRect(), pad = parseFloat(getComputedStyle(el).paddingLeft);
    const by = a.left < b.left + pad - 1 ? a.left - b.left - pad : a.right > b.right - pad + 1 ? a.right - b.right + pad : 0;
    if (by) el.scrollBy({ left: by, behavior: first || matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }, [mine, flat]);
  const turnBy = (way: 1 | -1) => rail.current?.scrollBy({ left: way * rail.current.clientWidth, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  return <section className={k.shelf} data-origin={id} aria-label={name}>
    <header className={k.head}>
      <button type="button" className={k.pin} data-pin aria-pressed={pinned} aria-label={name + " 핀"} title={pinned ? "핀 빼기" : "핀 꽂기"} onClick={e => pin?.(e.currentTarget)}><Icon name="tack" size={19} filled={pinned}/></button>
      <h3>{name}{by && <small>{by}</small>}{count !== undefined && <b>{count.toLocaleString()}{unit}</b>}</h3>
      {link && <button type="button" className={k.link} onClick={link.act}>{link.text}</button>}
      {!flat && (more.prev || more.next) && <div className={k.turn}>
        <button type="button" aria-label={name + " 이전"} disabled={!more.prev} onClick={() => turnBy(-1)}><Icon name="prev" size={18}/></button>
        <button type="button" aria-label={name + " 다음"} disabled={!more.next} onClick={() => turnBy(1)}><Icon name="next" size={18}/></button>
      </div>}
    </header>
    {note}{!cards.length ? null : flat ? <div className={k.wall}>{cards.map(c => c.id === mine ? [c.card, <div key="opened" className={k.across}>{opened}</div>] : c.card)}</div>
      : <><div ref={rail} className={k.rail}>{cards.map(c => c.card)}</div>{mine && opened}</>}
  </section>;
}

/** 한 줄에 놓는 카드 수. 나머지는 "모두 보기"에서 본다 */
export const page = 12;
export type Section<T> = { id: string; name: string; by?: string; unit: string; items: T[]; note?: ReactNode };
/** 화면에 놓을 줄. 핀을 꽂은 줄이 먼저 온다. within이면 핀을 꽂은 줄만, whole이면 그 갈래만 */
export const inOrder = <T extends { id: string }>(sections: T[], pins: readonly string[], within: boolean, whole?: string) => whole ? sections.filter(s => s.id === whole)
  : [...sections.filter(s => pins.includes(s.id)), ...within ? [] : sections.filter(s => !pins.includes(s.id))];
/** 갈래마다 한 줄씩 놓고, 누른 카드는 그 줄 아래에 펼친다. 투자사와 창업 공간이 같이 쓴다 */
export function Shelves<T>({ body, list, pins, pin, within, whole, see, opened, open, turn, lead, idOf, card, inside, none }: {
  body: RefObject<HTMLDivElement | null>; /** inOrder로 고른 줄 */ list: Section<T>[]; pins: readonly string[]; pin: (id: string, button: HTMLElement) => void;
  /** 핀을 꽂은 줄만 볼 때. 맞는 것이 없어도 제목을 남겨 핀을 뺄 수 있게 한다 */ within: boolean; /** 모두 보는 갈래 */ whole?: string; see: (id?: string) => void;
  /** 펼친 카드: 갈래/번호. 한 곳이 여러 갈래에 있을 수 있다 */ opened?: string; open: (id?: string) => void;
  turn: string; /** 카드 없이 맨 위에 펼친 것 */ lead?: ReactNode | false; idOf: (x: T) => string;
  card: (x: T, section: Section<T>, hands: { id: string; on: boolean; press: (card: HTMLElement) => void }) => ReactNode;
  inside: (x: T, close: () => void) => ReactNode; none: string;
}) {
  const at = turn + whole, [more, setMore] = useState({ at, limit: page }), limit = more.at === at ? more.limit : page;
  const hold = useHeld(body, opened);
  const shown = list.filter(s => whole || within || s.items.length || s.note), close = () => open(undefined);
  function look(id?: string) {
    see(id);
    requestAnimationFrame(() => (!id && body.current?.querySelector(`[data-origin="${whole}"]`) || body.current)?.scrollIntoView({ behavior: "instant" }));
  }
  return <>
    {lead}
    {shown.map(s => {
      const of = (x: T) => s.id + "/" + idOf(x), chosen = s.items.find(x => of(x) === opened);
      return <Shelf key={s.id} id={s.id} name={s.name} by={s.by} count={s.note ? undefined : s.items.length} unit={s.unit} note={s.note} flat={!!whole} turn={turn} moved={pins.join()}
        pinned={pins.includes(s.id)} pin={button => pin(s.id, button)} chosen={opened} opened={chosen && inside(chosen, close)}
        cards={s.items.filter((x, i) => i < (whole ? limit : page) || x === chosen).map(x => { const id = of(x); return { id, card: card(x, s, { id, on: id === opened, press: el => { hold(id, el); open(id === opened ? undefined : id); } }) }; })}
        link={whole ? { text: "갈래별로 보기", act: () => look() } : s.items.length > page ? { text: "모두 보기", act: () => look(s.id) } : undefined}/>;
    })}
    {whole && list[0]?.items.length > limit && <button type="button" className={w.more} onClick={() => setMore({ at, limit: limit + page })}>더 보기<small>{limit} / {list[0].items.length}</small></button>}
    {!lead && !list.some(s => s.items.length || s.note) && <div className={c.none} role="status">{none}</div>}
  </>;
}
