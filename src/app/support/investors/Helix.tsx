"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { arrival } from "@/app/RouteMotion";
import { createSpace, easer, seeded, type Frame, type Projected, type Space, type V3 } from "@/app/universe/space";
import { fields, kinds, type Firm, type Kind } from "./finder";
import styles from "./investors.module.css";

// The investor DNA: the long axis runs from seed money (left) to growth money (right).
// One strand stands for the investors, the other for the founder's company; every
// investor is a base pair between them. Inside each stage the pairs are ordered by
// field, so a chosen field lights up as a "gene" in every stage at once.
export const bands: { kind: Kind; stage: string; from: number; to: number; tone: string }[] = [
  { kind: "ac", stage: "씨앗", from: -1.55, to: -.55, tone: "#78eee0" },
  { kind: "tips", stage: "초기·R&D", from: -.5, to: .5, tone: "#ffd479" },
  { kind: "vc", stage: "성장", from: .55, to: 1.55, tone: "#b8a8ff" },
];
const strands = [{ side: 1, tone: "#c9bcff" }, { side: -1, tone: "#8ff3e6" }];
const TURN = Math.PI * 2; // one full twist per stage
const RADIUS = .34;
const HIDDEN: Projected = { x: -999, y: -999, depth: 0, scale: 0, visible: false };

type Pair = { id: number; kind: Kind; x: number; side: number; size: number; tone: string; latest: string; fields: string[] };

function at(x: number, side: number, angle: number): V3 {
  const phase = x * TURN + angle;
  return { x, y: side * RADIUS * Math.cos(phase), z: side * RADIUS * Math.sin(phase) };
}

function primary(f: Firm) {
  const i = fields.findIndex(field => f.fields?.includes(field));
  return i >= 0 ? i : f.fields?.includes("전분야") ? fields.length : fields.length + 1;
}

type Props = {
  firms: Firm[];
  shown: Set<number>;
  covered: boolean;
  kind: Kind | "";
  field: string;
  recent: boolean;
  since: string;
  selected?: number;
  counts: Record<Kind, number>;
  pick(id?: number): void;
  chooseKind(kind: Kind): void;
  className?: string;
};

export default function Helix({ firms, shown, covered, kind, field, recent, since, selected, counts, pick, chooseKind, className }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const space = useRef<Space | null>(null);
  const twist = useRef({ angle: 0, speed: 1 });
  const hits = useRef<{ id: number; x: number; y: number }[]>([]);
  const down = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const [hover, setHover] = useState<number>();
  const [lit] = useState(() => easer(0));
  /** where each pair sits along the axis right now; it glides when a field gathers its "gene" */
  const spot = useRef(new Map<string, number>());
  const layout = useRef<{ field: string; shown: Set<number> | null; x: Map<string, number> }>({ field: "", shown: null, x: new Map() });

  const pairs = useMemo<Pair[]>(() => {
    const rnd = seeded(905);
    return bands.flatMap(band => {
      const members = firms.filter(f => f.kinds.includes(band.kind))
        .sort((a, b) => primary(a) - primary(b) || (b.vc?.liveSize ?? 0) - (a.vc?.liveSize ?? 0));
      return members.map((f, i) => ({
        id: f.id, kind: band.kind, tone: band.tone, latest: f.vc?.latest ?? "", fields: f.fields ?? [],
        x: band.from + (band.to - band.from) * (i + .5) / members.length,
        side: (rnd() * 2 - 1) * .8,
        size: 1.3 + (f.vc ? Math.min(2.4, Math.log10(1 + f.vc.liveSize) * .75) : .5),
      }));
    });
  }, [firms]);

  const live = useRef({ shown, kind, field, recent, since, selected, hover, pairs });
  useLayoutEffect(() => { live.current = { shown, kind, field, recent, since, selected, hover, pairs }; });

  // With a field chosen, the matching pairs of every stage gather into one run in its middle.
  function targets(L: typeof live.current) {
    const cache = layout.current;
    if (cache.field === L.field && cache.shown === L.shown) return cache.x;
    const x = new Map<string, number>();
    for (const band of bands) {
      const list = L.pairs.filter(p => p.kind === band.kind);
      if (!L.field) { for (const p of list) x.set(p.kind + p.id, p.x); continue; }
      const hit = list.filter(p => L.shown.has(p.id)), miss = list.filter(p => !L.shown.has(p.id));
      const width = band.to - band.from;
      const span = width * Math.max(.3, Math.min(.8, hit.length / Math.max(1, list.length)));
      const start = (band.from + band.to - span) / 2, end = start + span, gap = .04;
      hit.forEach((p, i) => x.set(p.kind + p.id, start + span * (i + .5) / hit.length));
      const left = Math.ceil(miss.length / 2), right = miss.length - left;
      miss.forEach((p, i) => x.set(p.kind + p.id, i < left
        ? band.from + (start - gap - band.from) * (i + .5) / left
        : end + gap + (band.to - end - gap) * (i - left + .5) / right));
    }
    layout.current = { field: L.field, shown: L.shown, x };
    return x;
  }

  function draw(f: Frame) {
    const L = live.current;
    const ctx = f.ctx;
    const tw = twist.current;
    if (!f.reduced) tw.angle += f.dt * .32 * tw.speed;
    const angle = tw.angle;
    const depthOf = (q: Projected) => Math.max(0, Math.min(1, (q.depth / RADIUS + 1) / 2));

    // backbone: two strands, brighter on the near side
    for (const { side, tone } of strands) {
      let prev = f.project(at(-1.62, side, angle));
      for (let x = -1.6; x <= 1.621; x += .02) {
        const q = f.project(at(x, side, angle));
        f.fibre(prev, q, tone, .18 + .5 * depthOf(q), 1.1 + 1.4 * q.scale * depthOf(q));
        prev = q;
      }
    }
    // the ladder's own rungs, faint
    for (let x = -1.55; x <= 1.551; x += .05) {
      const a = f.project(at(x, 1, angle)), b = f.project(at(x, -1, angle));
      f.fibre(a, b, "#9fb4dd", .07, .8);
    }

    const k = f.reduced ? 1 : 1 - Math.exp(-f.dt / .28);
    const glide = f.reduced ? 1 : 1 - Math.exp(-f.dt / .55);
    const goalX = targets(L);
    const focused = L.field || L.selected !== undefined;
    hits.current.length = 0;
    let picked: Projected | null = null, hovered: Projected | null = null;
    for (const p of L.pairs) {
      const on = L.shown.has(p.id) && (!L.kind || L.kind === p.kind);
      const sel = L.selected === p.id;
      const goal = sel ? 1.5 : !on ? .07 : focused ? (L.field ? 1 : .3) : .55;
      const key = p.kind + p.id, aim = goalX.get(key) ?? p.x;
      const now = spot.current.get(key) ?? aim;
      const x = Math.abs(aim - now) < 1e-4 ? aim : now + (aim - now) * glide;
      spot.current.set(key, x);
      const glow = lit.to(key, goal, k);
      const q = f.project(at(x, p.side, angle));
      if (!q.visible) continue;
      if (on && (L.field || sel)) {
        f.fibre(f.project(at(x, 1, angle)), f.project(at(x, -1, angle)), p.tone, (sel ? .7 : .12) * Math.min(1, glow), sel ? 1.6 : .7);
      }
      const size = p.size * Math.sqrt(q.scale) * (.75 + .5 * depthOf(q));
      if (glow > .62 || p.size > 3.2) f.glow(p.tone, q.x, q.y, size * (2 + 1.2 * glow), Math.min(1, .22 + .42 * glow));
      else {
        ctx.globalAlpha = Math.min(1, glow * (.6 + .5 * depthOf(q)));
        ctx.fillStyle = p.tone;
        ctx.fillRect(q.x - size / 2, q.y - size / 2, size, size);
      }
      if (on && L.recent && p.latest >= L.since && !f.reduced) {
        const wave = (f.t * .55 + p.side * 3 + 3) % 1;
        ctx.globalAlpha = .55 * (1 - wave);
        ctx.strokeStyle = p.tone;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(q.x, q.y, (4 + 16 * wave) * q.scale, 0, TURN);
        ctx.stroke();
      }
      if (sel) {
        ctx.globalAlpha = .9;
        ctx.strokeStyle = p.tone;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(q.x, q.y, 13 * q.scale, 0, TURN);
        ctx.stroke();
        if (!picked || (L.kind && p.kind === L.kind)) picked = q;
      }
      if (on) {
        hits.current.push({ id: p.id, x: q.x, y: q.y });
        if (L.hover === p.id && !hovered) hovered = q;
      }
    }
    for (const band of bands) {
      f.place(`band-${band.kind}`, f.project({ x: (band.from + band.to) / 2, y: -RADIUS - .2, z: 0 }), .3);
    }
    f.place("picked", picked ?? HIDDEN, .7);
    f.place("hover", hovered && L.hover !== L.selected ? hovered : HIDDEN, .6);
  }

  const painter = useRef(draw);
  useLayoutEffect(() => { painter.current = draw; });

  useEffect(() => {
    const scene = createSpace(canvas.current!, overlay.current!, {
      draw: frame => painter.current(frame), fit: .62, fitX: 1.82, pitch: .14, yaw: 0,
      arrive: arrival(location.pathname)?.move,
    });
    space.current = scene;
    return () => { scene.dispose(); space.current = null; };
  }, []);

  useEffect(() => { space.current?.setCovered(covered); }, [covered]);

  // A pick stops the twist and glides to the pair; letting go lets the helix turn again.
  useEffect(() => {
    const scene = space.current;
    if (!scene) return;
    const sameKind = pairs.find(p => p.id === selected && (!kind || p.kind === kind));
    const pair = sameKind ?? pairs.find(p => p.id === selected);
    twist.current.speed = pair ? 0 : 1;
    const x = pair ? spot.current.get(pair.kind + pair.id) ?? pair.x : 0;
    scene.focus(pair ? at(x, pair.side, twist.current.angle) : null, 1.8);
  }, [selected, kind, pairs]);

  useEffect(() => { space.current?.wake(); }, [shown, field, recent, hover]);

  useEffect(() => {
    const el = canvas.current!.parentElement!;
    function wheel(e: WheelEvent) {
      if (innerWidth < 901) return;
      e.preventDefault();
      space.current?.zoomBy(Math.exp(-e.deltaY * .0012));
    }
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);

  function nearest(e: React.PointerEvent, reach: number) {
    const box = canvas.current!.getBoundingClientRect();
    const x = e.clientX - box.left, y = e.clientY - box.top;
    let best: number | undefined, gap = reach;
    for (const h of hits.current) {
      const d = Math.hypot(h.x - x, h.y - y);
      if (d < gap) { gap = d; best = h.id; }
    }
    return best;
  }

  const name = (id?: number) => firms.find(f => f.id === id)?.name ?? "";

  return (
    <div className={`${styles.helix} ${className ?? ""}`}>
      <canvas ref={canvas} className={styles.helixCanvas} aria-hidden="true" />
      <div className={styles.helixStage} data-hover={hover !== undefined}
        onPointerDown={e => {
          if (e.button !== 0 && e.pointerType === "mouse") return;
          down.current = { x: e.clientX, y: e.clientY, moved: false };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={e => {
          const start = down.current;
          if (!start) {
            if (e.pointerType === "mouse") {
              const id = nearest(e, 12);
              if (id !== hover) setHover(id);
            }
            return;
          }
          const dx = e.clientX - start.x, dy = e.clientY - start.y;
          if (!start.moved && Math.hypot(dx, dy) < 5) return;
          start.moved = true;
          space.current?.rotate(dx, dy);
          down.current = { x: e.clientX, y: e.clientY, moved: true };
        }}
        onPointerUp={e => {
          const start = down.current;
          down.current = null;
          if (!start || start.moved) return;
          const id = nearest(e, e.pointerType === "mouse" ? 14 : 22);
          if (id !== undefined) pick(id === selected ? undefined : id);
          else if (selected !== undefined) pick(undefined);
        }}
        onPointerCancel={() => { down.current = null; }}
        onPointerLeave={() => { if (!down.current && hover !== undefined) setHover(undefined); }}
      />
      <div ref={overlay} className={styles.helixPins}>
        {bands.map(b => <button key={b.kind} type="button" data-pin={`band-${b.kind}`} className={styles.bandPin}
          style={{ "--tone": b.tone } as React.CSSProperties} aria-pressed={kind === b.kind} onClick={() => chooseKind(b.kind)}>
          {b.stage}<span> · {kinds.find(x => x.id === b.kind)!.label}</span> <b>{counts[b.kind]}</b>
        </button>)}
        <div data-pin="picked" className={styles.namePin} aria-hidden="true">{name(selected)}</div>
        <div data-pin="hover" className={styles.namePin} data-soft="true" aria-hidden="true">{name(hover)}</div>
      </div>
      <p className={styles.legend} aria-hidden="true">
        <span style={{ "--tone": strands[0].tone } as React.CSSProperties}>투자사 가닥</span>
        <span style={{ "--tone": strands[1].tone } as React.CSSProperties}>우리 회사 가닥</span>
        <em>왼쪽 씨앗 → 오른쪽 성장</em>
      </p>
      <div className={styles.helixTools} role="group" aria-label="시점 조절">
        <button type="button" aria-label="가까이" onClick={() => space.current?.zoomBy(1.25)}>＋</button>
        <button type="button" aria-label="멀리" onClick={() => space.current?.zoomBy(.8)}>－</button>
        <button type="button" aria-label="처음 시점으로" onClick={() => { pick(undefined); space.current?.reset(); }}>⟲</button>
      </div>
    </div>
  );
}
