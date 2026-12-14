"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { LogoMark } from "@/components/ui/LogoMark";
import { ScrollUnlock } from "@/app/mentoring/ScrollUnlock";
import { universeHref } from "@/app/support/journey";
import { worlds, type World } from "@/app/support/worlds";
import { createSpace, type Frame, type Space } from "./space";
import styles from "./world.module.css";

type Props = {
  id: Exclude<World, "support">;
  /** one short sentence under the title */
  intro: string;
  draw: (frame: Frame) => void;
  /** receives the camera when the world opens and null when it closes */
  onSpace: (space: Space | null) => void;
  /** HTML buttons with data-pin that ride on the 3D points */
  pins: ReactNode;
  /** changes whenever the set of pins changes, so the camera can find them again */
  pinsKey: string;
  panel: ReactNode;
  /** a short line for the bottom sheet handle on phones */
  peek: string;
  /** clicking empty space (not a drag) */
  onBackground?: () => void;
  fit?: number;
  fitX?: number;
  spin?: number;
  pitch?: number;
  yaw?: number;
};

export default function WorldFrame({ id, intro, draw, onSpace, pins, pinsKey, panel, peek, onBackground, fit, fitX, spin = .05, pitch, yaw }: Props) {
  const world = worlds[id];
  const canvas = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const aside = useRef<HTMLElement>(null);
  const header = useRef<HTMLElement>(null);
  const painter = useRef(draw);
  const space = useRef<Space | null>(null);
  const tell = useRef(onSpace);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(false);
  const [hint, setHint] = useState(true);
  const [open, setOpen] = useState(true);

  useLayoutEffect(() => { painter.current = draw; tell.current = onSpace; });

  useEffect(() => {
    const timer = setTimeout(() => setHint(false), 9000);
    return () => clearTimeout(timer);
  }, []);

  useLayoutEffect(() => {
    const scene = createSpace(canvas.current!, overlay.current!, { draw: f => painter.current(f), fit, fitX, spin, pitch, yaw });
    space.current = scene;
    tell.current(scene);
    const before = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = before;
      scene.dispose();
      space.current = null;
      tell.current(null);
    };
  }, [fit, fitX, spin, pitch, yaw]);

  useLayoutEffect(() => { space.current?.rebind(); }, [pinsKey]);

  // Keep the 3D centre clear of the panel (right column on wide screens, bottom sheet on phones).
  useEffect(() => {
    const panelEl = aside.current!, top = header.current!;
    const measure = () => {
      const wide = matchMedia("(min-width: 900px)").matches;
      const box = panelEl.getBoundingClientRect();
      space.current?.setInset(wide ? innerWidth - box.left : 0, wide ? 0 : Math.max(0, innerHeight - box.top), top.getBoundingClientRect().bottom);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(panelEl);
    observer.observe(document.documentElement);
    measure();
    return () => observer.disconnect();
  }, [open]);

  useEffect(() => {
    const el = stage.current!;
    function wheel(e: WheelEvent) {
      e.preventDefault();
      space.current?.zoomBy(Math.exp(-e.deltaY * .0012));
      setHint(false);
    }
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);

  return (
    <main className={styles.world} style={{ "--tone": world.tone } as CSSProperties}>
      <ScrollUnlock />
      <canvas ref={canvas} className={styles.canvas} aria-hidden="true" />
      <div ref={stage} className={styles.stage}
        onPointerDown={e => {
          if (e.button !== 0 && e.pointerType === "mouse") return;
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (pointers.current.size === 1) moved.current = false;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={e => {
          const prev = pointers.current.get(e.pointerId);
          if (!prev) return;
          const all = [...pointers.current.values()];
          if (all.length === 2) {
            const [a, b] = all;
            const before = Math.hypot(a.x - b.x, a.y - b.y);
            pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            const [c, d] = [...pointers.current.values()];
            const after = Math.hypot(c.x - d.x, c.y - d.y);
            if (before > 0) space.current?.zoomBy(after / before);
            moved.current = true;
            return;
          }
          const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
          if (!moved.current && Math.hypot(dx, dy) < 5) return;
          moved.current = true;
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          space.current?.rotate(dx, dy);
          setHint(false);
        }}
        onPointerUp={e => {
          pointers.current.delete(e.pointerId);
          if (!pointers.current.size && !moved.current) onBackground?.();
        }}
        onPointerCancel={e => { pointers.current.delete(e.pointerId); }}
      />
      <div ref={overlay} className={styles.pins}>{pins}</div>

      <header ref={header} className={styles.header}>
        <Link href="/" className={styles.brand} aria-label="온에어플래닛 홈"><LogoMark /></Link>
        <div className={styles.title}>
          <small>{world.label}</small>
          <h1>{world.name}</h1>
        </div>
        <nav className={styles.nav} aria-label="공간 이동">
          <Link href={universeHref} aria-label="우주 지도"><span aria-hidden="true">✦</span><em>우주 지도</em></Link>
          <Link href={world.href} className={styles.plain}>기본 화면으로</Link>
        </nav>
      </header>

      <p className={styles.intro} data-quiet={!hint}>{intro}</p>

      <div className={styles.tools} role="group" aria-label="시점 조절">
        <button type="button" aria-label="가까이" onClick={() => space.current?.zoomBy(1.25)}>＋</button>
        <button type="button" aria-label="멀리" onClick={() => space.current?.zoomBy(.8)}>－</button>
        <button type="button" aria-label="처음 시점으로" onClick={() => space.current?.reset()}>⟲</button>
      </div>
      {hint && <p className={styles.hint} aria-hidden="true">드래그해서 돌리고 · 빛나는 점을 눌러 보세요</p>}

      <aside ref={aside} className={styles.panel} data-open={open} aria-label={world.name + " 안내"}>
        <button type="button" className={styles.handle} aria-expanded={open} onClick={() => setOpen(o => !o)}>
          <span>{peek}</span><b aria-hidden="true">{open ? "접기 ▾" : "펼치기 ▴"}</b>
        </button>
        <div className={styles.panelBody}>{panel}</div>
      </aside>
    </main>
  );
}
