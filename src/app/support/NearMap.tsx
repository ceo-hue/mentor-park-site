import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { outlineOf, outlines, outlineUnit } from "./korea";
import { arrange, fit, KM, spotOf, type Place } from "./near";
import n from "./nearMap.module.css";

type View = { x: number; y: number; s: number };
export type NearProps = {
  me: Place;
  /** PC 의 오른쪽 칸 */
  desk?: boolean;
  /** 네이버 지도에 긋는 선의 색 */
  tone?: string;
  /** 목록에서 가리킨 곳 */
  lit?: Place;
  /** 이름표에 적을 곳과 건수 */
  spots: { place: Place; count: number }[];
  /** 목록에서 보고 있는 곳: 밝히고 선으로 잇는다 */
  at?: Place;
  pick: (place: Place) => void;
  /** 위에 덮인 검색창의 높이 */
  covered: number;
  /** 값이 바뀌면 내 위치로 돌아온다 */
  home: number;
};
const steps = [5, 10, 20, 50, 100, 200];
const same = (a: Place | undefined, b: Place) => a?.region === b.region && a.district === b.district;

/** 땅은 한 번만 그리고, 옮기고 키우는 것은 바깥에서 한다 */
function Land({ me, at }: { me: Place; at?: Place }) {
  const lands = useMemo(() => outlines(), []);
  const mine = outlineOf(me.region, me.district), theirs = at && outlineOf(at.region, at.district);
  return lands.map(a => <path key={a.region + a.district} d={a.path} vectorEffect="non-scaling-stroke"
    data-me={a.region === me.region && a.district === mine || undefined} data-at={at && a.region === at.region && a.district === theirs || undefined}/>);
}

/** 내 위치를 가운데에 둔 지도. 손가락으로 옮기고, 두 손가락으로 키운다 */
export default function NearMap({ me, spots, at, pick, covered, home }: NearProps) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [view, setView] = useState<View>();
  const now = useRef<View>(undefined), flight = useRef(0);
  const fingers = useRef(new Map<number, { x: number; y: number }>()), moved = useRef(false);
  const from = spotOf(me)!, to = at && !same(at, me) ? spotOf(at) : undefined;
  const middle = covered + (size.h - covered) / 2;
  const put = (v: View) => { now.current = v; setView(v); };

  useEffect(() => {
    const el = box.current!;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    const watch = new ResizeObserver(measure);
    watch.observe(el); measure();
    return () => watch.disconnect();
  }, []);

  // 고른 곳이 20km 안이면 내 위치를 가운데에, 더 멀면 둘이 함께 보이게 물러난다
  const { x: fx, y: fy } = from, tx = to?.x, ty = to?.y;
  useEffect(() => {
    if (!size.w || !size.h) return;
    const next = fit({ x: fx, y: fy }, tx === undefined || ty === undefined ? undefined : { x: tx, y: ty }, size.w, size.h - covered);
    cancelAnimationFrame(flight.current);
    const start = now.current;
    if (!start || matchMedia("(prefers-reduced-motion: reduce)").matches) { flight.current = requestAnimationFrame(() => put(next)); return; }
    let t0: number | undefined;
    const step = (t: number) => {
      const p = Math.min(1, (t - (t0 ??= t)) / 420), k = 1 - (1 - p) ** 3;
      put({ x: start.x + (next.x - start.x) * k, y: start.y + (next.y - start.y) * k, s: start.s * (next.s / start.s) ** k });
      if (p < 1) flight.current = requestAnimationFrame(step);
    };
    flight.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(flight.current);
  }, [fx, fy, tx, ty, size, covered, home]);

  function down(e: PointerEvent) {
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.current.size === 1) moved.current = false;
  }
  function move(e: PointerEvent) {
    const last = fingers.current.get(e.pointerId), v = now.current;
    if (!last || !v) return;
    const dx = e.clientX - last.x, dy = e.clientY - last.y;
    if (!moved.current) {
      if (Math.hypot(dx, dy) < 5) return;
      moved.current = true;
      cancelAnimationFrame(flight.current);
      box.current!.setPointerCapture(e.pointerId);
    }
    const other = [...fingers.current].find(([id]) => id !== e.pointerId)?.[1];
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!other) { put({ ...v, x: v.x - dx / v.s, y: v.y - dy / v.s }); return; }
    // 두 손가락: 벌린 만큼 키우고, 다른 손가락이 짚은 땅은 그 자리에 둔다
    const rect = box.current!.getBoundingClientRect();
    const grow = Math.hypot(e.clientX - other.x, e.clientY - other.y) / Math.max(1, Math.hypot(last.x - other.x, last.y - other.y));
    const s = Math.max(350, Math.min(14000, v.s * grow));
    const ox = other.x - rect.left - size.w / 2, oy = other.y - rect.top - middle;
    put({ s, x: v.x + ox / v.s - ox / s, y: v.y + oy / v.s - oy / s });
  }
  const up = (e: PointerEvent) => { fingers.current.delete(e.pointerId); };

  const at2 = (p: { x: number; y: number }) => ({ x: size.w / 2 + (p.x - view!.x) * view!.s, y: middle + (p.y - view!.y) * view!.s });
  let pins = null, rings = null, line = null, mine = null;
  if (view && size.w) {
    const m = at2(from), k = view.s / KM;
    const shown = steps.filter(km => km * k > 44 && km * k < Math.max(size.w, size.h) * .56).slice(0, 2);
    rings = shown.map(km => <circle key={km} cx={m.x} cy={m.y} r={km * k}/>);
    if (to) { const p = at2(to); line = <line x1={m.x} y1={m.y} x2={p.x} y2={p.y}/>; }
    // 보고 있는 곳, 가까운 곳의 이름이 먼저다
    // 오른쪽 아래의 둥근 단추 자리도 비운다
    const marks = shown.map(km => ({ km, x: m.x + km * k * .34, y: m.y + km * k * .94 })).filter(r => r.y < size.h - 34 && r.y > covered && !(covered && r.x > size.w - 140 && r.y > size.h - 92));
    const taken = [[m.x - 46, m.y - 17, m.x + 46, m.y + 17], ...marks.map(r => [r.x - 22, r.y - 10, r.x + 22, r.y + 10]), ...covered ? [[size.w - 118, size.h - 82, size.w, size.h]] : []];
    pins = arrange(spots.flatMap(s => { const p = spotOf(s.place); return p && !same(me, s.place) ? [{ ...s, ...at2(p), name: s.place.district || s.place.region, on: same(at, s.place), far: Math.hypot(p.x - fx, p.y - fy) }] : []; })
      .filter(({ x, y }) => x > 6 && x < size.w - 6 && y > covered + 4 && y < size.h - 26)
      .sort((a, b) => Number(b.on) - Number(a.on) || a.far - b.far), taken, [0, size.w])
      .map(({ place, count, x, y, on, name, named }) => <button key={place.region + place.district} type="button" className={n.pin} data-dot={!named || undefined} aria-pressed={on}
        aria-label={`${place.region} ${place.district} ${count}건`} style={{ left: x, top: y }} onClick={() => pick(place)}>{named && name + " "}<b>{count}</b></button>);
    const count = spots.find(s => same(me, s.place))?.count ?? 0;
    mine = <button type="button" className={n.me} style={{ left: m.x, top: m.y }} aria-label={`내 위치 ${me.district || me.region} ${count}건`} onClick={() => pick(me)}><i/>{me.district || me.region} <b>{count}</b></button>;
    pins = <>{marks.map(r => <span key={r.km} className={n.km} style={{ left: r.x, top: r.y }}>{r.km}km</span>)}{pins}</>;
  }
  return <div ref={box} className={n.near} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
    onClickCapture={e => { if (moved.current) { e.preventDefault(); e.stopPropagation(); moved.current = false; } }}
    onWheel={e => { const v = now.current; if (v) { cancelAnimationFrame(flight.current); put({ ...v, s: Math.max(350, Math.min(14000, v.s * Math.exp(-e.deltaY * .0012))) }); } }}>
    <svg aria-hidden="true" width={size.w} height={size.h}>
      {view && <g transform={`translate(${size.w / 2 - view.x * view.s} ${middle - view.y * view.s}) scale(${view.s / outlineUnit})`}><Land me={me} at={to && at}/></g>}
      {rings}{line}
    </svg>
    {pins}{mine}
  </div>;
}
