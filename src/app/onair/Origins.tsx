import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "./Icon";
import { Dawn } from "@/components/ui/toggles/Marks";
import { order, originInfo, origins, originTitle, type Origin } from "./origin-list";
import o from "./origins.module.css";

/**
 * 공고를 받아 오는 기관. 누르면 그 기관의 공고만 본다.
 * 기관 로고는 쓰지 않는다. 허락이 따로 필요하고, 기관이 이 사이트를 후원하는 것처럼 보일 수 있다
 */
export function Origins({ options, value, onChange }: { options: Map<Origin, number>; value: Origin | "all"; onChange: (next: Origin | "all") => void }) {
  const list = origins.filter(x => options.has(x.id));
  if (!list.length) return null;
  return <div className={o.origins} role="group" aria-label="공식 자료를 받아 오는 기관">
    <span><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 1.8 16.6 4v5.2c0 4.1-2.7 7.2-6.6 9-3.9-1.8-6.6-4.9-6.6-9V4z"/><path d="m6.9 9.9 2.2 2.2 4.1-4.4"/></svg>공식 자료</span>
    {list.map(({ id, name }) => <button type="button" key={id} aria-pressed={value === id} disabled={!options.get(id) && value !== id}
      onClick={() => onChange(value === id ? "all" : id)}>{name}</button>)}
  </div>;
}

function Site({ id }: { id: Origin }) {
  const info = originInfo(id);
  return info && <a className={o.site} href={info.url} target="_blank" rel="noreferrer" aria-label={`${info.by || info.title} 누리집 (새 창)`}>{info.by && <i>{info.by} </i>}누리집</a>;
}
/** 한 기관만 볼 때의 제목. 오른쪽에서 원래 누리집을 확인할 수 있다 */
export function OriginTitle({ id, count, className }: { id: Origin; count?: number; className: string }) {
  return <h3 className={className + " " + o.title}>{originTitle(id)}<b>{count}건</b><Site id={id}/></h3>;
}

/**
 * 기관 줄은 모두 접어 두고 고른 것만 펼친다. 검색한 말이 있으면(wide) 결과가 바로 보이게 모두 편다.
 * 지도나 주소로 연 공고(chosen)는 그 기관의 줄을 편다
 */
export function useFolds(wide: boolean, chosen?: { id: string; origin: Origin }) {
  const [seen, setSeen] = useState<{ wide: boolean; id?: string }>({ wide: false }), [open, setOpen] = useState<Set<Origin>>(() => new Set());
  if (seen.wide !== wide || seen.id !== chosen?.id) {
    const next = new Set(seen.wide === wide ? open : wide ? order : []);
    if (chosen) next.add(chosen.origin);
    setSeen({ wide, id: chosen?.id }); setOpen(next);
  }
  const turn = (id: Origin) => { const next = new Set(open); if (!next.delete(id)) next.add(id); setOpen(next); };
  return [open, turn] as const;
}

/** 한 기관의 공고를 옆으로 넘기는 줄. 접으면 이름과 건수, 어떤 공고가 있는지(kinds)만 남는다. 고른 공고의 내용(open)은 줄 바로 아래에 펼친다 */
export function Shelf({ id, count, shown, first, kinds, unfolded, fold, rail, all, open, children }: {
  id: Origin; count: number; shown: number; /** 맨 앞 공고. 차례가 바뀌면 줄을 처음부터 보인다 */ first?: string; kinds: string[]; unfolded: boolean; fold: () => void; rail: string; all: () => void; open?: { title: string; close: () => void; body: ReactNode }; children: ReactNode;
}) {
  const root = useRef<HTMLElement>(null), pressed = useRef(false), box = useRef<HTMLUListElement>(null), [ends, setEnds] = useState([true, true]);
  function look() {
    const el = box.current;
    if (!el) return;
    const next = [el.scrollLeft < 4, el.scrollLeft + el.clientWidth > el.scrollWidth - 4];
    setEnds(was => was[0] === next[0] && was[1] === next[1] ? was : next);
  }
  useEffect(() => {
    const watch = new ResizeObserver(look);
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, [shown]);
  const opened = !!open;
  useEffect(() => { if (!opened) box.current?.scrollTo({ left: 0, behavior: "instant" }); }, [first]); // eslint-disable-line react-hooks/exhaustive-deps
  // 펼친 줄이 화면 아래로 넘치면 보이는 만큼만 올린다
  useEffect(() => {
    if (pressed.current && unfolded) root.current?.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    pressed.current = false;
  }, [unfolded]);
  function turn(way: number) {
    const el = box.current!, card = el.querySelector<HTMLElement>("[data-id]"), step = (card?.offsetWidth ?? 250) + 12;
    el.scrollBy({ left: way * step * Math.max(1, Math.floor(el.clientWidth / step)), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }
  const name = originTitle(id);
  return <section ref={root} className={o.shelf} aria-label={name} data-unfolded={unfolded || undefined}>
    <div className={o.bar}>
      <h3><button type="button" aria-expanded={unfolded} onClick={() => { pressed.current = true; fold(); }}>
        <span>{name}<b>{count}건</b></span><small>{kinds.join(" · ")}</small><Dawn size={26}/>
      </button></h3>
      {unfolded && <Site id={id}/>}
      {unfolded && !(ends[0] && ends[1]) && <span className={o.turn}>
        <button type="button" aria-label={name + " 이전 공고"} disabled={ends[0]} onClick={() => turn(-1)}><Icon name="prev" size={17}/></button>
        <button type="button" aria-label={name + " 다음 공고"} disabled={ends[1]} onClick={() => turn(1)}><Icon name="next" size={17}/></button>
      </span>}
    </div>
    <ul ref={box} hidden={!unfolded} data-shelf className={o.rail + " " + rail} onScroll={look}>
      {children}
      {count > shown && <li className={o.all}><button type="button" onClick={all}><span>{name}</span><b>{count}건 모두 보기</b></button></li>}
    </ul>
    {open && unfolded && <div className={o.open} data-open>
      <div className={o.now}><b>{open.title}</b><button type="button" aria-label="공고 접기" onClick={open.close}><Icon name="close" size={18}/></button></div>
      {open.body}
    </div>}
  </section>;
}
