import { useEffect, useRef, useState, type ReactNode } from "react";
import { Dawn } from "@/components/ui/toggles/Marks";
import { order, originInfo, origins, originTitle, type Origin } from "./origin-list";
import o from "./origins.module.css";
import r from "./rows.module.css";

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
/**
 * 기관 줄은 모두 접어 두고 고른 것만 펼친다. 검색한 말이 있으면(wide) 결과가 바로 보이게 모두 편다.
 * 지도나 주소로 연 공고(chosen)는 그 기관의 줄을 편다.
 * 펼친 줄에는 몇 건씩만 두고(each) 더 보기로 이어 붙인다(more)
 */
export function useFolds(wide: boolean, chosen?: { id: string; origin: Origin }) {
  const [seen, setSeen] = useState<{ wide: boolean; id?: string }>({ wide: false }), [open, setOpen] = useState<Set<Origin>>(() => new Set()), [more, setMore] = useState<Partial<Record<Origin, number>>>({});
  if (seen.wide !== wide || seen.id !== chosen?.id) {
    const next = new Set(seen.wide === wide ? open : wide ? order : []);
    if (chosen) next.add(chosen.origin);
    setSeen({ wide, id: chosen?.id }); setOpen(next);
  }
  const turn = (id: Origin) => { const next = new Set(open); if (!next.delete(id)) next.add(id); setOpen(next); };
  return { open, turn, each: (id: Origin) => 5 + (more[id] ?? 0), more: (id: Origin) => setMore(was => ({ ...was, [id]: (was[id] ?? 0) + 10 })) };
}

/** 한 기관의 공고를 담는 판. 접으면 이름과 건수, 어떤 공고가 있는지(kinds)만 남는다. 지도 옆에서는 옆으로 넘기지 않고 아래로만 읽는다 */
export function Shelf({ id, count, shown, kinds, unfolded, fold, more, children }: {
  id: Origin; count: number; shown: number; kinds: string[]; unfolded: boolean; fold: () => void; more: () => void; children: ReactNode;
}) {
  const root = useRef<HTMLElement>(null), pressed = useRef(false);
  // 펼친 판이 화면 아래로 넘치면 보이는 만큼만 올린다
  useEffect(() => {
    if (pressed.current && unfolded) root.current?.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    pressed.current = false;
  }, [unfolded]);
  const name = originTitle(id);
  return <section ref={root} className={r.panel} aria-label={name} data-unfolded={unfolded || undefined}>
    <div className={r.bar}>
      <h3><button type="button" aria-expanded={unfolded} onClick={() => { pressed.current = true; fold(); }}>
        <span>{name}<b>{count}건</b></span><small>{kinds.join(" · ")}</small><Dawn size={26}/>
      </button></h3>
      {unfolded && <Site id={id}/>}
    </div>
    <ul hidden={!unfolded} className={r.rows}>{children}</ul>
    {unfolded && count > shown && <button type="button" className={r.more} onClick={more}>더 보기<small>{shown} / {count}</small></button>}
  </section>;
}
