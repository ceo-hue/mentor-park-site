import { useEffect, useId, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode, type RefObject } from "react";
import { Icon } from "./Icon";
import m from "./map.module.css";

export type Sheet = "peek" | "open";
/** 지원사업과 투자사가 함께 쓰는 것: 판의 높이와 둘을 오가는 단추 */
export type Stage = { sheet: Sheet; setSheet: (next: Sheet) => void; switcher: ReactNode };

type Props = {
  label: string;
  /** paper: 밝은 네이버 지도 */
  tone?: "violet" | "paper";
  sheet: Sheet; setSheet: (next: Sheet) => void;
  /** low: 목록이 올라와 지도가 위쪽 띠만 남았을 때 */
  map: (low: boolean) => ReactNode;
  search: ReactNode; chips: ReactNode; tools?: ReactNode;
  switcher: ReactNode; note: ReactNode; jump?: ReactNode;
  scroll: RefObject<HTMLDivElement | null>;
  onScroll?: () => void;
  children: ReactNode;
};

/** 휴대폰의 지도 화면: 지도가 바탕이고, 목록은 아래에서 끌어 올린다 */
export function MapStage({ label, tone, sheet, setSheet, map, search, chips, tools, switcher, note, jump, scroll, onScroll, children }: Props) {
  const panel = useRef<HTMLElement>(null), id = useId();
  const drag = useRef<{ y: number; x: number; base: number; travel: number; on: boolean; at: number; last: number; time: number; speed: number }>(undefined);
  const dragged = useRef(false);
  const [low, setLow] = useState(sheet === "open");
  // 지도는 판이 다 올라온 뒤에 작아지고, 내려가기 시작할 때 커진다
  useEffect(() => {
    let timer = 0;
    const turn = () => { if (drag.current?.on) timer = window.setTimeout(turn, 120); else setLow(sheet === "open"); };
    timer = window.setTimeout(turn, sheet === "open" ? 290 : 0);
    return () => clearTimeout(timer);
  }, [sheet]);
  // 판이 놓인 자리는 CSS 가 정한다. 손을 뗀 다음 그 자리로 미끄러진다
  useLayoutEffect(() => {
    const el = panel.current!;
    if (drag.current) return;
    void el.offsetHeight;
    delete el.dataset.drag;
    el.style.transform = "";
  }, [sheet]);

  function begin(x: number, y: number) {
    const el = panel.current!, travel = el.offsetHeight - parseFloat(getComputedStyle(el).getPropertyValue("--peek"));
    drag.current = { x, y, travel, base: sheet === "open" ? 0 : travel, on: false, at: 0, last: y, time: performance.now(), speed: 0 };
  }
  /** 위아래로 움직이면 판을 잡는다 */
  function pull(x: number, y: number) {
    const d = drag.current, el = panel.current!;
    if (!d) return false;
    if (!d.on) {
      if (Math.abs(y - d.y) < 6 || Math.abs(y - d.y) < Math.abs(x - d.x)) return false;
      d.on = true; d.y = y;
      dragged.current = true;
      el.dataset.drag = "";
      el.style.transform = `translateY(${d.base}px)`;
      if (sheet === "peek") setSheet("open");
    }
    const t = performance.now();
    d.speed = d.speed * .4 + (y - d.last) / Math.max(1, t - d.time) * .6;
    d.last = y; d.time = t;
    d.at = Math.max(0, Math.min(d.travel, d.base + y - d.y));
    el.style.transform = `translateY(${d.at}px)`;
    return true;
  }
  function drop() {
    const d = drag.current, el = panel.current!;
    drag.current = undefined;
    if (!d?.on) return;
    const next: Sheet = Math.abs(d.speed) > .35 ? d.speed < 0 ? "open" : "peek" : d.at < d.travel / 2 ? "open" : "peek";
    delete el.dataset.drag;
    // 같은 쪽으로 돌아갈 때는 상태가 바뀌지 않으므로 여기서 놓아 준다
    requestAnimationFrame(() => { el.style.transform = ""; });
    setSheet(next);
    setTimeout(() => { dragged.current = false; }, 0);
  }
  const keep = useRef({ begin, pull, drop });
  useEffect(() => { keep.current = { begin, pull, drop }; });

  // 펼친 목록의 맨 위에서 아래로 당기면 판이 내려간다
  useEffect(() => {
    const el = scroll.current;
    if (!el || sheet !== "open") return;
    let held = false;
    const start = (e: TouchEvent) => { held = e.touches.length === 1 && el.scrollTop <= 0; if (held) keep.current.begin(e.touches[0].clientX, e.touches[0].clientY); };
    const move = (e: TouchEvent) => {
      if (!held) return;
      const { clientX, clientY } = e.touches[0], d = drag.current;
      if (d && !d.on && clientY < d.y - 4) { held = false; drag.current = undefined; return; }
      if (keep.current.pull(clientX, clientY) && e.cancelable) e.preventDefault();
    };
    const end = () => { if (held) keep.current.drop(); held = false; };
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", end); el.addEventListener("touchcancel", end);
    return () => {
      el.removeEventListener("touchstart", start); el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end); el.removeEventListener("touchcancel", end);
    };
  }, [sheet, scroll]);

  function down(e: PointerEvent) {
    if (!e.isPrimary || e.button) return;
    if (sheet === "open" && !(e.target as Element).closest("[data-grip]")) return;
    begin(e.clientX, e.clientY);
  }
  const grab = (e: PointerEvent) => {
    if (e.pointerType === "touch" && drag.current && sheet === "open" && !drag.current.on && !(e.target as Element).closest("[data-grip]")) return;
    if (drag.current && pull(e.clientX, e.clientY) && !panel.current!.hasPointerCapture(e.pointerId)) panel.current!.setPointerCapture(e.pointerId);
  };

  return <div className={m.stage} data-sheet={sheet} data-low={low || undefined} data-tone={tone}>
    <div className={m.map} role="region" aria-label={label + " 지도"}>{map(low)}</div>
    <div className={m.over}>
      <div className={m.find}>{search}</div>
      <div className={m.chips}>{chips}</div>
    </div>
    {tools && <div className={m.tools}>{tools}</div>}
    <section ref={panel} className={m.panel} aria-label={label + " 목록"} onPointerDown={down} onPointerMove={grab} onPointerUp={drop} onPointerCancel={drop}
      onClickCapture={e => { if (dragged.current) { e.preventDefault(); e.stopPropagation(); } }}>
      <div data-grip>
        <button type="button" className={m.grip} aria-expanded={sheet === "open"} aria-controls={id} aria-label={sheet === "open" ? "목록 접기" : "목록 펼치기"}
          onClick={() => setSheet(sheet === "open" ? "peek" : "open")}><i/></button>
        <div className={m.head}>{switcher}<p role="status">{note}</p></div>
      </div>
      {jump && sheet === "open" && <div className={m.jump} data-grip>{jump}</div>}
      <div id={id} ref={scroll} className={sheet === "open" ? m.list : m.rail} onScroll={onScroll}>{children}</div>
    </section>
  </div>;
}

/** 지도 위의 작은 고르기 단추 */
export function Chip<T extends string>({ label, unit, options, value, onChange }: {
  label: string; unit: string; options: { id: T; label: string; count: number }[]; value: T; onChange: (id: T) => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null), id = useId();
  const picked = value !== options[0]?.id && options.find(o => o.id === value);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", away);
    document.addEventListener("focusin", away);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("focusin", away); };
  }, [open]);
  return <div ref={box} className={m.pick} onKeyDown={e => { if (e.key === "Escape") setOpen(false); }}>
    <button type="button" className={m.chip} data-on={!!picked || undefined} aria-expanded={open} aria-controls={id}
      aria-label={picked ? `${label}: ${picked.label}` : label} onClick={() => setOpen(!open)}><span>{picked ? picked.label : label}</span></button>
    {open && <div id={id} role="group" aria-label={label + " 선택"} className={m.options}>
      {options.map(o => <button type="button" key={o.id} aria-pressed={o.id === value} disabled={!o.count && o.id !== value}
        onClick={() => { onChange(o.id); setOpen(false); }}>{o.label} <b>{o.count}{unit}</b></button>)}
    </div>}
  </div>;
}

/** 옆으로 넘기는 카드 줄에서 지금 앞에 있는 카드 */
export function frontOf(rail: HTMLElement) {
  const cards = [...rail.querySelectorAll<HTMLElement>("li[data-id]")];
  if (rail.scrollLeft + rail.clientWidth >= rail.scrollWidth - 4 && rail.scrollLeft > 4) return cards.at(-1)?.dataset.id;
  return cards.find(c => c.offsetLeft - rail.scrollLeft > -c.offsetWidth / 2)?.dataset.id;
}
export function toCard(rail: HTMLElement | null, id: string, smooth = true) {
  const card = rail?.querySelector<HTMLElement>(`li[data-id="${id}"]`);
  if (!rail || !card) return;
  const behavior = smooth && !matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth" : "instant";
  const shelf = card.closest<HTMLElement>("[data-shelf]");
  if (shelf) {
    const at = card.getBoundingClientRect(), row = card.closest("section")!.getBoundingClientRect();
    shelf.scrollTo({ left: shelf.scrollLeft + at.left - shelf.getBoundingClientRect().left - 16, behavior });
    rail.scrollTo({ top: rail.scrollTop + row.top - rail.getBoundingClientRect().top, behavior });
  } else if (rail.scrollWidth > rail.clientWidth + 1) rail.scrollTo({ left: card.offsetLeft - 16, behavior });
  else rail.scrollTo({ top: card.offsetTop - 6, behavior });
}
export const PlaceChip = ({ name, on, press }: { name?: string; on: boolean; press: () => void }) =>
  <button type="button" className={m.chip + " " + m.place} data-on={on || undefined} aria-haspopup="dialog" aria-label={name ? "내 위치 " + name : "내 위치 고르기"} onClick={press}>
    <Icon name="pin" size={16}/><span>{name ?? "내 위치"}</span></button>;
