"use client";

import { useViewed, Views } from "@/components/Views";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { PosterSkin } from "./Art";
import type { Item } from "./directory";
import { Icon } from "./Icon";
import { useSheet, useWide } from "./useSheet";
import s from "./plaza.module.css";
import t from "./talk.module.css";
import p from "./programs.module.css";

type Props = {
  items: Item[]; chosen?: Item; grid: ReactNode;
  /** 프로그램을 연다. 비우면 처음의 포스터 화면으로 */
  go: (key?: string) => void;
  heart: (item: Item) => ReactNode;
  /** 내 일정에 담기, 참석 기록 */
  marks: (item: Item) => ReactNode;
  /** 바깥 기록만 있는 프로그램의 안내 */
  read: (item: Item) => ReactNode;
};

const Poster = ({ item, className }: { item: Item; className: string }) => <span className={className}>
  {/* eslint-disable-next-line @next/next/no-img-element */}
  {item.event!.poster ? <img src={item.event!.poster} alt=""/> : <PosterSkin event={item.event!}/>}
</span>;

/** 포스터를 누르면 왼쪽은 프로그램 목록, 오른쪽은 그 행사의 내용. 좁은 화면에서는 화면을 덮는다 */
export function ProgramBoard({ items, chosen, grid, go, ...rest }: Props) {
  const wide = useWide();
  const sheet = useSheet(!!chosen, chosen?.id);
  // 나뉘는 순간 두 칸이 메뉴 바로 아래에 오게 해, 오른쪽 칸이 잘리지 않는다
  // 서버는 화면 크기를 모른다. 바깥 기록은 넓은 화면의 모양으로 먼저 보내, 내용이 처음부터 글에 담긴다
  const beside = !!chosen && (wide ?? chosen.event!.external);
  const split = useRef<HTMLDivElement>(null), parted = !!chosen && !!wide;
  useEffect(() => { if (parted) split.current?.scrollIntoView({ block: "start", behavior: "instant" }); }, [parted]);
  return <>
    {chosen && beside ? <div ref={split} className={p.split}>
      <ul className={p.list}>{items.map(i => <li key={i.id} data-on={i.id === chosen.id || undefined}>
        <button type="button" aria-current={i.id === chosen.id ? "true" : undefined} onClick={() => go(i.event!.key)}>
          <Poster item={i} className={p.thumb}/>
          <span className={p.text}><em>{i.kind}</em><strong>{i.title}</strong><span>{i.date}</span>{i.place && <span>{i.place}</span>}<Views item={i.id}/></span>
        </button>
      </li>)}</ul>
      <section className={p.pane} data-page={!chosen.event!.external || undefined} aria-label="프로그램 내용"><Program key={chosen.id} item={chosen} close={() => go()} {...rest}/></section>
    </div> : grid}
    <dialog ref={sheet} className={s.modal + " " + t.modal + " " + t.sheet + " " + p.sheet} aria-label={chosen?.title} onCancel={e => { e.preventDefault(); go(); }}>
      {chosen && wide === false && <Program key={chosen.id} item={chosen} close={() => go()} {...rest}/>}
    </dialog>
  </>;
}

function Program({ item, close, heart, marks, read }: { item: Item; close: () => void } & Pick<Props, "heart" | "marks" | "read">) {
  useViewed(item.id);
  const [ready, setReady] = useState(false);
  const event = item.event!;
  return <>
    <div className={p.bar}>
      <span>{item.kind} <Views item={item.id}/></span>
      {!event.external && marks(item)}
      {heart(item)}
      <button type="button" className={p.close} aria-label="닫기" onClick={close}><Icon name="close"/></button>
    </div>
    {event.external ? <article className={p.record}>
      <Poster item={item} className={p.poster}/>
      <div><h2>{item.title}</h2><p className={p.when}>{item.date}{item.place && <><br/>{item.place}</>}</p>{read(item)}</div>
    </article> : <div className={p.page} aria-busy={!ready}>
      {!ready && <p role="status">불러오는 중…</p>}
      {/* 행사 화면을 그대로 띄운다. 칸의 폭에 맞춰 행사 화면이 스스로 줄을 바꾼다 */}
      <iframe src={item.href + "?in=plaza"} title={item.title} onLoad={() => setReady(true)}/>
    </div>}
  </>;
}
