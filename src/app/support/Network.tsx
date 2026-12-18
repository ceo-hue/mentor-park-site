import Link from "next/link";
import { universeHref } from "./journey";
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { LogoMark } from "@/components/ui/LogoMark";
import { createScene } from "./scene";
import { formatCount, topics, type Entry, type IndexedProgram } from "./catalog";
import styles from "./support.module.css";

type Props = {
  catalog: IndexedProgram[];
  results: Entry[];
  counts: number[];
  active: number[];
  focus?: Entry;
  toggle: (topic: number) => void;
  select: (entry: Entry) => void;
  conditions: ReactNode;
  covered: boolean;
  remember: () => void;
};

export default function Network({ catalog, results, active, counts, focus, toggle, select, conditions, covered, remember }: Props) {
  const scene = useRef<ReturnType<typeof createScene> | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const labels = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; yaw: number; pitch: number; moved: boolean } | null>(null);
  const [hover, setTip] = useState<{ x: number; y: number; entry: Entry; results: Entry[]; active: number[] }>();
  const tip = hover?.results === results && hover.active === active ? hover : undefined;
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    const el = canvas.current!;
    const graph = createScene(el, catalog);
    scene.current = graph;
    const markers = Array.from(labels.current!.querySelectorAll("i"));
    const resize = () => graph.resize(markers);
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    resize();
    return () => {
      observer.disconnect();
      graph.dispose();
      scene.current = null;
    };
  }, [catalog]);

  useEffect(() => { scene.current?.setCovered(covered); }, [covered, catalog]);

  useEffect(() => {
    scene.current?.filter(results, active);
  }, [results, active, catalog]);

  useEffect(() => {
    scene.current?.highlight(tip?.entry.id ?? focus?.id);
  }, [tip, focus, catalog]);

  useEffect(() => {
    scene.current?.zoomTo(zoom);
  }, [zoom, catalog]);

  function hit(event: PointerEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - rect.left, y = event.clientY - rect.top;
    const id = scene.current?.hit(x, y, event.pointerType === "mouse" ? 8 : 18);
    const entry = results.find(p => p.id === id);
    if (!entry) return;
    return { x: Math.min(rect.width - 120, Math.max(120, x)), y: y < 100 ? y + 90 : y, entry, results, active };
  }

  function move(event: PointerEvent<HTMLCanvasElement>) {
    const graph = scene.current;
    if (!graph) return;
    const start = drag.current;
    if (start && event.pointerId === start.id) {
      const dx = event.clientX - start.x, dy = event.clientY - start.y;
      if (!start.moved && Math.hypot(dx, dy) < 4) return;
      start.moved = true;
      graph.turn(start.yaw + dx * .007, start.pitch - dy * .006);
    } else if (event.pointerType === "mouse") {
      setTip(hit(event));
    }
  }

  const highlighted = tip?.entry ?? focus;
  return (
    <div className={styles.network}>
      <canvas ref={canvas} className={tip ? styles.pointing : undefined} aria-hidden="true"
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
            const target = hit(event);
            if (target) select(target.entry);
          }
          drag.current = null;
          setTip(undefined);
        }}
        onPointerCancel={() => { drag.current = null; }}
        onPointerLeave={() => setTip(undefined)}
      />
      <Link className={styles.core} aria-label="온에어플래닛 서비스 탐색" href={universeHref} onClick={remember}>
        <LogoMark className={styles.planet} />
        <span>온에어 스페이스 ↗</span>
      </Link>
      <dialog className={styles.conditions} ref={dialog} aria-label="내 창업 조건"
        onKeyDown={event => event.stopPropagation()}
        onClick={event => { if (event.target === dialog.current) dialog.current.close(); }}>
        <div>
          <h3>내 창업 조건</h3>
          {conditions}
          <button onClick={() => dialog.current?.close()}>검색 결과 {formatCount(results.length)}건 보기</button>
        </div>
      </dialog>
      <div ref={labels} role="group" aria-label="지원 분야를 여러 개 선택하면 모두 해당하는 사업이 표시됩니다.">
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
      {tip && <div className={styles.tip} style={{ left: tip.x, top: tip.y }}>{tip.entry.name}</div>}
      <div className={styles.mapTools}>
        <button className={styles.conditionsButton} aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>내 창업 조건</button>
        <span>드래그로 회전 · 점을 눌러 상세 보기</span>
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
