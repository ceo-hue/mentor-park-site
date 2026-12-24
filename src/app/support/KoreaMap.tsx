import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { createKoreaScene, type Tag } from "./koreaScene";
import { districtAt, districtsIn, nationwide, orbit, regionAt, regionNames } from "./korea";
import { formatCount, regionsOf, topics, type Entry, type IndexedProgram } from "./catalog";
import { roles, type Campus, type School } from "./schools";
import planet from "@/components/ui/planet.module.css";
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
  /** 지금 신청받는 사업이 없는 시·군·구도 흐린 이름으로 보일지 */
  quiet: boolean;
  counts: number[];
  active: number[];
  region: string;
  district: string;
  focus?: Mark;
  toggle: (topic: number) => void;
  select: (mark: Mark) => void;
  choose: (region: string, district: string) => void;
  conditions: ReactNode;
  covered: boolean;
};

/** 고리 아래쪽 앞, 제주와 겹치지 않는 자리 */
const ringLabel = { x: Math.cos(1.2) * orbit.x, y: Math.sin(1.2) * orbit.y };

/** 전국 지원사업 지도. 브레인(Network.tsx)과 같은 자리에서 분야를 고르고, 지역을 누르면 그 고장으로 다가간다 */
export default function KoreaMap({ catalog, schools, campuses, results, everywhere, quiet, active, counts, region, district, focus, toggle, select, choose, conditions, covered }: Props) {
  const scene = useRef<ReturnType<typeof createKoreaScene> | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const labels = useRef<HTMLDivElement>(null);
  const names = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; yaw: number; pitch: number; moved: boolean } | null>(null);
  const [hover, setTip] = useState<{ x: number; y: number; entry: Mark; results: Entry[] }>();
  const [pointing, setPointing] = useState(false);
  const tip = hover?.results === results ? hover : undefined;
  const [zoom, setZoom] = useState(1);
  const inside = !!region && region !== nationwide;

  const tags = useMemo(() => {
    const tally = new Map<string, number>();
    for (const p of everywhere) for (const r of regionsOf(p)) {
      if (!inside) tally.set(r, (tally.get(r) ?? 0) + 1);
      else if (r === region && p.district) tally.set(p.district, (tally.get(p.district) ?? 0) + 1);
    }
    if (!inside) return [
      ...regionNames.map(name => ({ name, region: name, district: "", count: tally.get(name) ?? 0, ...regionAt(name) })),
      { name: nationwide, region: nationwide, district: "", count: tally.get(nationwide) ?? 0, ...ringLabel },
    ];
    if (quiet) for (const name of districtsIn(region)) if (!tally.has(name)) tally.set(name, 0);
    return [...tally].flatMap(([name, count]) => {
      const at = districtAt(region, name);
      return at ? [{ name, region, district: name, count, ...at }] : [];
    }).sort((a, b) => b.count - a.count);
  }, [everywhere, quiet, inside, region]);

  useEffect(() => {
    const el = canvas.current!;
    const view = createKoreaScene(el, [
      ...catalog.map(p => ({ id: p.id, links: p.links, region: regionsOf(p)[0], district: p.district, seat: p.seat })),
      ...schools.map(s => ({ id: s.id, links: s.runs.flatMap(r => roles[r].links), region: s.region, district: s.district, seat: [s.region, s.district, s.name], school: true })),
    ]);
    scene.current = view;
    const markers = Array.from(labels.current!.querySelectorAll("i"));
    const resize = () => view.resize(markers);
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    resize();
    return () => {
      observer.disconnect();
      view.dispose();
      scene.current = null;
    };
  }, [catalog, schools]);

  useEffect(() => { scene.current?.setCovered(covered); }, [covered, catalog, schools]);
  useEffect(() => { scene.current?.filter([...results, ...campuses].map(p => p.id), active, region, district); }, [results, campuses, active, region, district, catalog, schools]);
  useEffect(() => {
    const nodes = Array.from(names.current!.querySelectorAll<HTMLElement>("button"));
    scene.current?.label(tags.map((t, i): Tag => ({ ...t, el: nodes[i] })));
  }, [tags, catalog, schools]);
  useEffect(() => { scene.current?.highlight(tip?.entry.id ?? focus?.id); }, [tip, focus, catalog, schools]);
  useEffect(() => { scene.current?.zoomTo(zoom); }, [zoom, catalog, schools]);

  function pick(nextRegion: string, nextDistrict: string) {
    setZoom(1);
    // 고른 곳을 다시 누르면 한 단계 위로
    if (nextDistrict) choose(nextRegion, nextDistrict === district ? "" : nextDistrict);
    else choose(nextRegion === region && nextRegion === nationwide ? "" : nextRegion, "");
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

  const highlighted = tip?.entry ?? focus;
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
          if (!drag.current.moved) {
            const { entry, spot } = at(event);
            if (entry) select(entry);
            else if (spot) pick(spot.region, spot.district);
          }
          drag.current = null;
          setTip(undefined);
        }}
        onPointerCancel={() => { drag.current = null; }}
        onPointerLeave={leave}
      />
      <dialog className={styles.conditions} ref={dialog} aria-label="내 창업 조건"
        onKeyDown={event => event.stopPropagation()}
        onClick={event => { if (event.target === dialog.current) dialog.current.close(); }}>
        <div>
          <h3>내 창업 조건</h3>
          {conditions}
          <button className={`${planet.sky} ${planet.wide}`} onClick={() => dialog.current?.close()}>검색 결과 {formatCount(results.length)}건 보기</button>
        </div>
      </dialog>
      {/* 이름표: 마우스와 손가락은 아래 지도가 함께 받고, 키보드와 화면 낭독기는 버튼으로 고른다 */}
      <div ref={names} className={map.names} role="group" aria-label={inside ? `${region} 시·군·구` : "지역"}>
        {tags.map(t => <button key={t.region + t.district} type="button" className={map.name} data-ring={t.region === nationwide || undefined}
          aria-pressed={t.district ? t.district === district : t.region === region} disabled={!t.count && !t.district} data-quiet={!t.count && !!t.district || undefined}
          onFocus={() => scene.current?.point({ region: t.region, district: t.district })} onBlur={() => scene.current?.point()}
          onClick={() => pick(t.region, t.district)}>{t.name}{(!!t.count || !t.district) && <> <small>{formatCount(t.count)}</small></>}</button>)}
      </div>
      <div ref={labels} role="group" aria-label="지원 분야 (여러 개 선택)">
        {topics.map(({ label, color }, i) => {
          const on = active.includes(i);
          return (
            <button key={label} className={styles.topic} aria-pressed={on}
              style={{ "--tone": color, "--row": Math.floor(i / 2), "--column": i % 4 } as CSSProperties}
              data-related={highlighted?.links.includes(i)}
              onPointerEnter={() => scene.current?.preview(i)} onPointerLeave={() => scene.current?.preview()}
              onFocus={() => scene.current?.preview(i)} onBlur={() => scene.current?.preview()}
              disabled={!on && !counts[i]} onClick={() => toggle(i)}>
              <span>{label}</span>
              <small>{formatCount(counts[i])}건</small>
              <i aria-hidden="true" />
            </button>
          );
        })}
      </div>
      {region && <button type="button" className={map.back} onClick={() => pick("", "")}>← 전체 지도 <b>{region}{district && ` ${district}`}</b></button>}
      {tip && <div className={styles.tip} style={{ left: tip.x, top: tip.y }}>{tip.entry.name}</div>}
      <div className={styles.mapTools}>
        <button className={styles.conditionsButton} aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>내 창업 조건</button>
        <div>
          <button aria-label="축소" disabled={zoom <= .7} onClick={() => setZoom(Math.max(.7, zoom - .15))}>−</button>
          <button aria-label="시점 초기화" onClick={() => {
            scene.current?.reset();
            setZoom(1);
          }}>{Math.round(zoom * 100)}%</button>
          <button aria-label="확대" disabled={zoom >= 1.6} onClick={() => setZoom(Math.min(1.6, zoom + .15))}>+</button>
        </div>
      </div>
    </div>
  );
}
