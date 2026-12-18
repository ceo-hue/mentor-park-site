"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { arrival } from "@/app/RouteMotion";
import Link from "next/link";
import { LogoMark } from "@/components/ui/LogoMark";
import { ScrollUnlock } from "@/app/mentoring/ScrollUnlock";
import { SiteNav } from "@/app/support/SiteNav";
import { useAccountMenu } from "@/app/support/Account";
import { useMember } from "@/components/member/useMember";
import { worlds, type World } from "@/app/support/worlds";
import { createSpace, type Frame, type Space } from "./space";
import BackToSpace from "./BackToSpace";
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
  /** changes when something is picked in 3D; on phones the card slides back so the pick is in view */
  focus?: string;
  fit?: number;
  fitX?: number;
  spin?: number;
  pitch?: number;
  yaw?: number;
  /** extra buttons at the start of the header nav (the mentor space puts its mentor login here) */
};

export default function WorldFrame({ id, intro, draw, onSpace, pins, pinsKey, panel, peek, onBackground, focus, fit, fitX, spin = .05, pitch, yaw }: Props) {
  const member = useMember();
  const { myDialog, dialogs } = useAccountMenu(member);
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
  /** phones: how far the info card has been pulled up over the 3D (0 resting, 1 at the top) */
  const [level, setLevel] = useState(0);

  useLayoutEffect(() => { painter.current = draw; tell.current = onSpace; });

  useEffect(() => {
    const timer = setTimeout(() => setHint(false), 9000);
    return () => clearTimeout(timer);
  }, []);

  useLayoutEffect(() => {
    const scene = createSpace(canvas.current!, overlay.current!, { draw: f => painter.current(f), fit, fitX, spin, pitch, yaw, arrive: arrival(location.pathname)?.move });
    space.current = scene;
    tell.current(scene);
    // Wide screens: one fixed scene, nothing scrolls. Phones: the page scrolls the card over the fixed 3D.
    const root = document.documentElement, before = root.style.overflow;
    const wide = matchMedia("(min-width: 900px)");
    const lock = () => { root.style.overflow = wide.matches ? "hidden" : before; };
    lock();
    wide.addEventListener("change", lock);
    return () => {
      wide.removeEventListener("change", lock);
      root.style.overflow = before;
      scene.dispose();
      space.current = null;
      tell.current(null);
    };
  }, [fit, fitX, spin, pitch, yaw]);

  useLayoutEffect(() => { space.current?.rebind(); }, [pinsKey]);

  // Keep the 3D centre clear of the panel: the right column on wide screens; on phones the
  // part of the screen above the card, following it as the card is scrolled up.
  useEffect(() => {
    const panelEl = aside.current!, top = header.current!;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const wide = matchMedia("(min-width: 900px)").matches;
      const box = panelEl.getBoundingClientRect();
      const head = top.getBoundingClientRect().bottom;
      panelEl.style.setProperty("--head", head + "px");
      const rise = wide ? 0 : Math.min(1, Math.max(0, scrollY / Math.max(1, panelEl.offsetTop - head)));
      panelEl.parentElement!.style.setProperty("--rise", String(rise));
      setLevel(rise > .6 ? 3 : rise > .5 ? 2 : rise > .04 ? 1 : 0);
      space.current?.setCovered(!wide && box.top <= head);
      if (wide) {
        space.current?.setInset(innerWidth - box.left, 0, head);
        return;
      }
      const covered = Math.max(0, innerHeight - box.top);
      space.current?.setInset(0, Math.min(covered, innerHeight - head - 240), head);
    };
    const soon = () => { if (!frame) frame = requestAnimationFrame(measure); };
    const observer = new ResizeObserver(soon);
    observer.observe(panelEl);
    observer.observe(document.documentElement);
    addEventListener("scroll", soon, { passive: true });
    measure();
    return () => {
      observer.disconnect();
      removeEventListener("scroll", soon);
      cancelAnimationFrame(frame);
    };
  }, []);

  // Something picked in 3D (or from the list): on phones slide the card back down so the 3D shows it.
  const firstFocus = useRef(true);
  useEffect(() => {
    if (firstFocus.current) { firstFocus.current = false; return; }
    if (!focus || matchMedia("(min-width: 900px)").matches || scrollY < 4) return;
    scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [focus]);

  function slide() {
    const panelEl = aside.current!, head = header.current!.getBoundingClientRect().bottom;
    const up = scrollY < 24;
    scrollTo({ top: up ? panelEl.offsetTop - head + 4 : 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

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
        {/* 다른 3D 화면과 같은 머리 메뉴: ON AIR · MY */}
        <SiteNav member={member} myDialog={myDialog} />
      </header>
      {dialogs}

      <p className={styles.intro} data-quiet={!hint || level >= 1}>{intro}</p>

      <div className={styles.tools} role="group" aria-label="시점 조절">
        <button type="button" aria-label="가까이" onClick={() => space.current?.zoomBy(1.25)}>＋</button>
        <button type="button" aria-label="멀리" onClick={() => space.current?.zoomBy(.8)}>－</button>
        <button type="button" aria-label="처음 시점으로" onClick={() => space.current?.reset()}>⟲</button>
      </div>
      {hint && <p className={styles.hint} aria-hidden="true">드래그해서 돌리고 · 빛나는 점을 눌러 보세요</p>}

      <aside ref={aside} className={styles.panel} aria-label={world.name + " 안내"}>
        <button type="button" className={styles.handle} onClick={slide}>
          <span>{peek}</span><b aria-hidden="true">{level >= 2 ? "3D 보기 ▾" : "위로 올려 보기 ▴"}</b>
        </button>
        <div className={styles.panelBody}>{panel}</div>
      </aside>
      <BackToSpace show={level >= 3} className={styles.backTo} />
    </main>
  );
}
