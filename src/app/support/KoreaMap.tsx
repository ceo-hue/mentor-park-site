import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { createKoreaScene, type Tag } from "./koreaScene";
import { districtAt, districtsIn, nationwide, orbit, regionAt, regionNames } from "./korea";
import { formatCount, regionsOf, type Entry, type IndexedProgram } from "./catalog";
import { roles, type Campus, type School } from "./schools";
import styles from "./support.module.css";
import map from "./koreaMap.module.css";

/** 지도에서 누르는 별: 공고 하나, 또는 대학 하나 */
export type Mark = Pick<Entry, "id" | "name" | "links">;
type Props = {
  catalog: IndexedProgram[];
  schools: School[];
  /** 지금 조건에서 켜 둘 대학 */
  campuses: Campus[];
  results: Entry[];
  /** 지역을 고르지 않았을 때의 결과: 이름표의 건수 */
  everywhere: Entry[];
  /** 고른 조건이 없을 때: 지금 신청받는 사업이 없는 시·군·구도 흐린 이름으로 보인다 */
  quiet: boolean;
  region: string;
  district: string;
  focus?: Mark;
  select: (mark: Mark) => void;
  choose: (region: string, district: string) => void;
  covered: boolean;
  /** 광장의 지도: 모든 지역이 같은 모습이고, 확대 단추가 없다 */
  even?: boolean;
  /** 고른 시·군·구를 시·도 전체 안에서 보인다 */
  whole?: boolean;
  /** 겹치는 지역 이름을 서로 밀어 놓는다 */
  spread?: boolean;
  /** 지역을 골라도 다가가지 않고 이름만 켠다 */
  flat?: boolean;
};

/** 고리 아래쪽 앞, 제주와 겹치지 않는 자리 */
const ringLabel = { x: Math.cos(1.2) * orbit.x, y: Math.sin(1.2) * orbit.y };

/** 전국 지원사업 지도. 지도는 "어디"만 맡는다: 지역을 누르면 그 고장으로 다가가고, 무엇이 필요한지는 옆의 사업계획서에서 고른다 */
export default function KoreaMap({ catalog, schools, campuses, results, everywhere, quiet, region, district, focus, select, choose, covered, even, whole, spread, flat }: Props) {
  const scene = useRef<ReturnType<typeof createKoreaScene> | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const names = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; yaw: number; pitch: number; moved: boolean } | null>(null);
  const tapped = useRef<{ entry?: Mark; spot?: { region: string; district: string } }>(undefined);
  const [hover, setTip] = useState<{ x: number; y: number; entry: Mark; results: Entry[] }>();
  const [pointing, setPointing] = useState(false);
  const tip = hover?.results === results ? hover : undefined;
  const [zoom, setZoom] = useState(1);
  const inside = !flat && !!region && region !== nationwide;

  const tags = useMemo(() => {
    const tally = new Map<string, number>();
    for (const p of everywhere) for (const r of regionsOf(p)) {
      if (!inside) tally.set(r, (tally.get(r) ?? 0) + 1);
      else if (r === region && p.district) tally.set(p.district, (tally.get(p.district) ?? 0) + 1);
    }
    if (!inside) return [
      ...regionNames.map(name => ({ name, region: name, district: "", count: tally.get(name) ?? 0, ...regionAt(name) })),
      ...flat ? [] : [{ name: nationwide, region: nationwide, district: "", count: tally.get(nationwide) ?? 0, ...ringLabel }],
    ];
    if (quiet || even) for (const name of districtsIn(region)) if (!tally.has(name)) tally.set(name, 0);
    return [...tally].flatMap(([name, count]) => {
      const at = districtAt(region, name);
      return at ? [{ name, region, district: name, count, ...at }] : [];
    }).sort((a, b) => b.count - a.count);
  }, [everywhere, quiet, even, inside, region, flat]);

  useEffect(() => {
    const el = canvas.current!;
    const view = createKoreaScene(el, [
      ...catalog.map(p => ({ id: p.id, links: p.links, region: regionsOf(p)[0], district: p.district, seat: p.seat })),
      ...schools.map(s => ({ id: s.id, links: s.runs.flatMap(r => roles[r].links), region: s.region, district: s.district, seat: [s.region, s.district, s.name], school: true })),
    ]);
    scene.current = view;
    const observer = new ResizeObserver(view.resize);
    observer.observe(el);
    view.resize();
    return () => {
      observer.disconnect();
      view.dispose();
      scene.current = null;
    };
  }, [catalog, schools]);

  useEffect(() => { scene.current?.setCovered(covered); }, [covered, catalog, schools]);
  useEffect(() => { scene.current?.filter([...results, ...campuses].map(p => p.id), flat ? "" : region, district, whole); }, [results, campuses, region, district, whole, flat, catalog, schools]);
  useEffect(() => {
    const nodes = Array.from(names.current!.querySelectorAll<HTMLElement>("button"));
    scene.current?.label(tags.map((t, i): Tag => ({ ...t, el: nodes[i] })), spread);
  }, [tags, spread, catalog, schools]);
  useEffect(() => { scene.current?.highlight(tip?.entry.id ?? focus?.id); }, [tip, focus, catalog, schools]);
  useEffect(() => { scene.current?.zoomTo(zoom); }, [zoom, catalog, schools]);

  function pick(nextRegion: string, nextDistrict: string) {
    setZoom(1);
    // 고른 곳을 다시 누르면 한 단계 위로
    if (nextDistrict) choose(nextRegion, nextDistrict === district ? "" : nextDistrict);
    else choose(nextRegion === region && (flat || nextRegion === nationwide) ? "" : nextRegion, "");
  }

  function at(event: PointerEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - rect.left, y = event.clientY - rect.top;
    const found = scene.current?.hit(x, y, event.pointerType === "mouse" ? 9 : 18) ?? {};
    return { x: Math.min(rect.width - 120, Math.max(120, x)), y: y < 100 ? y + 90 : y,
      entry: (results as Mark[]).find(p => p.id === found.star) ?? campuses.find(p => p.id === found.star), spot: found.spot };
  }

  function move(event: PointerEvent<HTMLCanvasElement>) {
    const view = scene.current;
    if (!view) return;
    const start = drag.current;
    if (start && event.pointerId === start.id) {
      const dx = event.clientX - start.x, dy = event.clientY - start.y;
      if (!start.moved && Math.hypot(dx, dy) < 4) return;
      start.moved = true;
      view.turn(start.yaw + dx * .004, start.pitch - dy * .004);
    } else if (event.pointerType === "mouse") {
      const { x, y, entry, spot } = at(event);
      setTip(entry && { x, y, entry, results });
      setPointing(!!(entry || spot));
      view.point(spot);
    }
  }

  function leave() {
    setTip(undefined);
    setPointing(false);
    scene.current?.point();
  }

  return (
    <div className={styles.network}>
      <canvas ref={canvas} className={pointing ? styles.pointing : undefined} aria-hidden="true"
        onPointerDown={event => {
          if (!event.isPrimary || event.button !== 0 || !scene.current) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          const { yaw, pitch } = scene.current.orientation();
          drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, yaw, pitch, moved: false };
          setTip(undefined);
        }}
        onPointerMove={move}
        onPointerUp={event => {
          if (drag.current?.id !== event.pointerId) return;
          tapped.current = drag.current.moved ? undefined : at(event);
          drag.current = null;
          setTip(undefined);
        }}
        // 손가락을 뗀 뒤의 click 에서 고른다: 먼저 고르면 그 자리에 새로 생긴 단추가 같은 손짓에 눌린다
        onClick={() => {
          const { entry, spot } = tapped.current ?? {};
          tapped.current = undefined;
          if (entry) select(entry);
          else if (spot) pick(spot.region, spot.district);
        }}
        onPointerCancel={() => { drag.current = null; }}
        onPointerLeave={leave}
      />
      {/* 이름표: 마우스와 손가락은 아래 지도가 함께 받고, 키보드와 화면 낭독기는 버튼으로 고른다 */}
      <div ref={names} className={map.names} data-asked={!quiet || undefined} role="group" aria-label={inside ? `${region} 시·군·구` : "지역"}>
        {tags.map(t => <button key={t.region + t.district} type="button" className={map.name} data-ring={t.region === nationwide || undefined}
          aria-pressed={t.district ? t.district === district : t.region === region} disabled={!even && !t.count && !t.district} data-quiet={!even && !t.count || undefined}
          onFocus={() => scene.current?.point({ region: t.region, district: t.district })} onBlur={() => scene.current?.point()}
          onClick={() => pick(t.region, t.district)}>{t.name}{(even || !!t.count) && <> <small>{formatCount(t.count)}</small></>}</button>)}
      </div>
      {region && !flat && <button type="button" className={map.back} onClick={() => pick("", "")}>{!even && "← "}전체 지도 <b>{region}{district && ` ${district}`}</b></button>}
      {tip && <div className={styles.tip} style={{ left: tip.x, top: tip.y }}>{tip.entry.name}</div>}
      {!even && <div className={styles.mapTools}>
        <div>
          <button aria-label="축소" disabled={zoom <= .7} onClick={() => setZoom(Math.max(.7, zoom - .15))}>−</button>
          <button aria-label="시점 초기화" onClick={() => {
            scene.current?.reset();
            setZoom(1);
          }}>{Math.round(zoom * 100)}%</button>
          <button aria-label="확대" disabled={zoom >= 1.6} onClick={() => setZoom(Math.min(1.6, zoom + .15))}>+</button>
        </div>
      </div>}
    </div>
  );
}
