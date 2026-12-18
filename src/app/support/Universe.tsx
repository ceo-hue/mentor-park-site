"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { aim } from "@/app/RouteMotion";
import { useRouter } from "next/navigation";
import { LogoMark } from "@/components/ui/LogoMark";
import { useMember } from "@/components/member/useMember";
import { SiteNav } from "./SiteNav";
import { useAccountMenu } from "./Account";
import type { Mine } from "../universe/WorkspaceDialog";
import { journeyKey, resumeSupport } from "./journey";
import { exploreSpace } from "./universeScene";
import { mapIds, parents, spaceOf, worlds, type World, type Suggestion } from "./worlds";
import styles from "./universe.module.css";

// A visit from the finder may carry a recommendation, but opening the map
// never needs to reconstruct the search or download the catalog.
const noSubscribe = () => () => {};
function savedJourney() {
  try { return sessionStorage.getItem(journeyKey); } catch { return null; }
}
function recommendation(raw: string | null): { subject?: string; suggestion?: Suggestion } {
  if (!raw) return {};
  try {
    const { subject, suggestion } = JSON.parse(raw);
    return {
      subject: typeof subject === "string" ? subject : undefined,
      suggestion: suggestion && Object.hasOwn(worlds, suggestion.id) && typeof suggestion.reason === "string"
        ? suggestion : undefined,
    };
  } catch { return {}; }
}

export default function Universe({ links }: { links: number[][] }) {
  const router = useRouter();
  const journey = useSyncExternalStore(noSubscribe, savedJourney, () => null);
  const { suggestion } = useMemo(() => recommendation(journey), [journey]);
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
  const member = useMember();
  const [mine, setMine] = useState<Mine | null>(null);
  const { myDialog, dialogs, paused } = useAccountMenu(member, { inWorkspace: true, mine, onLoad: setMine });
  useEffect(() => {
    if (!member) return;
    let live = true;
    fetch("/mentoring/me/plaza?calendar=1", { credentials: "same-origin", cache: "no-store" })
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (live && d && !d.error && d.member) setMine(previous => previous ?? { liked: d.liked ?? [], schedule: d.schedule ?? [], activity: d.activity ?? [] }); })
      .catch(() => {});
    return () => { live = false; };
  }, [member]);

  useLayoutEffect(() => {
    const graph = exploreSpace(canvas.current!, links, field.current!);
    scene.current = graph;
    return () => {
      graph.dispose();
      scene.current = null;
    };
  }, [links]);

  useEffect(() => { scene.current?.recommend(suggested); }, [suggested]);
  useEffect(() => { scene.current?.pause(paused); }, [paused]);

  function choose(id: World) {
    if (leaving) return;
    setActive(id);
    scene.current?.highlight(id);
  }

  function travel(id: World) {
    if (leaving) return;
    setLeaving(id);
    const href = id === "support" && journey ? resumeSupport : spaceOf(id);
    router.prefetch(href);
    scene.current?.depart(id, () => {
      aim("down", innerWidth / 2, innerHeight / 2, spaceOf(id));
      router.push(href);
    });
  }

  return (
    <main className={styles.space} aria-label="온에어플래닛 서비스 탐색" data-exit={leaving}
      onPointerMove={e => {
        if (paused) return;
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
          <div className={styles.title}><LogoMark />
            {member ? <h1>MY <span>UNIVERSE</span></h1> : <h1>ONAIR PLANET <span>UNIVERSE</span></h1>}</div>
          <SiteNav member={member} myDialog={myDialog} />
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
              aria-label={`${worlds[id].name} 들어가기`}
              onClick={() => travel(id)}>
              {id === "support" && <LogoMark />}
              <span><b>{worlds[id].name}</b></span>
            </button>
          ))}
        </div>
      </div>
      {dialogs}
    </main>
  );
}
