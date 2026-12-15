import { useLayoutEffect, useRef, useState } from "react";
import { aim } from "@/app/RouteMotion";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogoMark } from "@/components/ui/LogoMark";
import type { createScene } from "./scene";
import { exploreSpace } from "./universeScene";
import { mapIds, parents, services, spaceOf, worlds, type World, type Suggestion } from "./worlds";
import styles from "./universe.module.css";

type Props = {
  brain: ReturnType<typeof createScene>;
  suggestion?: Suggestion;
  subject: string;
  dismiss: () => void;
  remember: () => void;
};

export default function Universe({ brain, suggestion, subject, dismiss, remember }: Props) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof exploreSpace>>(null);
  const [active, setActive] = useState<World>();
  const [leaving, setLeaving] = useState<World>();
  const drag = useRef<{ id: number; x: number; y: number; moved: boolean }>(null);
  const wasDragged = useRef(false);
  // A suggestion for a world that is not on the map points at its parent service.
  const suggested = suggestion && (mapIds.includes(suggestion.id) ? suggestion.id : parents[suggestion.id]);
  const selected = active ?? suggested;
  const target = selected && worlds[selected];

  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    const graph = exploreSpace(canvas.current!, brain, field.current!, suggested);
    scene.current = graph;
    const before = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    // A back-forward cache hit restores the live dialog at its last frame.
    function resume(e: PageTransitionEvent) { if (e.persisted) dismiss(); }
    window.addEventListener("pageshow", resume);
    return () => {
      window.removeEventListener("pageshow", resume);
      document.documentElement.style.overflow = before;
      graph.dispose();
      element.close();
    };
  }, [brain, suggested, dismiss]);

  function choose(id: World) {
    if (leaving) return;
    setActive(id);
    scene.current?.highlight(id);
  }

  function travel(id: World) {
    if (leaving) return;
    setLeaving(id);
    scene.current?.depart(id, () => {
      if (id === "support") dismiss();
      else {
        remember();
        // The map already flew to the world; the page change keeps dollying in.
        aim("down", innerWidth / 2, innerHeight / 2, spaceOf(id));
        router.push(spaceOf(id));
      }
    });
  }

  return (
    <dialog ref={dialog} className={styles.space} aria-label="온에어플래닛 서비스 탐색"
      data-exit={leaving} onCancel={e => { e.preventDefault(); travel("support"); }}
      onKeyDown={e => e.stopPropagation()}
      onPointerMove={e => {
        const start = drag.current;
        if (start && start.id === e.pointerId) {
          const dx = e.clientX - start.x, dy = e.clientY - start.y;
          if (!start.moved && Math.hypot(dx, dy) < 5) return;
          start.moved = true;
          start.x = e.clientX; start.y = e.clientY;
          scene.current?.rotate(dx, dy);
        } else if (e.pointerType === "mouse") {
          scene.current?.move(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1);
        }
      }}>
      <div className={styles.viewport}>
        <canvas ref={canvas} aria-hidden="true" />
        <header>
          <div className={styles.title}><LogoMark /> <h2>ONAIR PLANET <span>UNIVERSE</span></h2></div>
          <nav aria-label="서비스 바로가기">
            {services.slice(1).map(id => <Link key={id} href={worlds[id].href} onClick={remember}>{worlds[id].name}</Link>)}
          </nav>
          <button className={styles.close} onClick={() => travel("support")} aria-label="지원사업으로 돌아가기">
            <span>지원사업으로</span> ×
          </button>
        </header>
        <div ref={field} className={styles.field} role="group" aria-label="서비스 선택"
          onPointerDown={e => {
            if (!e.isPrimary || e.button !== 0) return;
            wasDragged.current = false;
            drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
            (e.target as HTMLElement).setPointerCapture(e.pointerId);
          }}
          onPointerCancel={() => { drag.current = null; }}
          onPointerUp={() => {
            wasDragged.current = !!drag.current?.moved;
            drag.current = null;
          }}
          onClickCapture={e => {
            if (wasDragged.current && e.detail) e.stopPropagation();
          }}>
          {mapIds.map(id => (
            <button key={id} data-node={id} aria-pressed={id === selected}
              style={{ "--tone": worlds[id].tone } as React.CSSProperties}
              onPointerEnter={e => { if (e.pointerType === "mouse" && !drag.current) scene.current?.highlight(id); }}
              onPointerLeave={() => scene.current?.highlight(active)}
              onFocus={e => { if (e.target.matches(":focus-visible")) choose(id); }}
              onClick={() => id === "support" ? travel(id) : choose(id)}>
              {id === "support" && <LogoMark />}
              <span><b>{worlds[id].name}</b><small>{worlds[id].label}</small></span>
            </button>
          ))}
        </div>
        <footer>
          <div aria-live="polite">
            <div className={styles.eyebrow}>
              {suggestion && selected === suggested ? "추천" : target?.name ?? "서비스 탐색"}
              {subject && <span>{subject}</span>}
            </div>
            <p>{suggestion && selected === suggested ? suggestion.reason : target?.description ??
              "관심 있는 공간을 선택해 보세요. 드래그하면 입체 모형을 돌려 볼 수 있습니다."}</p>
          </div>
          {selected && target ?
            <button className={styles.go} onClick={() => travel(selected)}>{target.action} <span>→</span></button>
            : <button className={styles.go} onClick={() => choose("mentor")}>멘토링 살펴보기 <span>→</span></button>}
        </footer>
      </div>
    </dialog>
  );
}
