"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import WorldFrame from "./WorldFrame";
import { easer, seeded, type Frame, type Space, type V3 } from "./space";
import type { EventStar } from "./data";
import styles from "./world.module.css";
import own from "./galaxy.module.css";

const filters = [
  { id: "all", label: "전체" },
  { id: "upcoming", label: "다가오는 행사" },
  { id: "past", label: "지난 행사" },
  { id: "lecture", label: "강의·강연" },
] as const;
type Filter = (typeof filters)[number]["id"];
const tone = { upcoming: "#ffd27a", site: "#ffe7db", record: "#cd9cff" };
const LEAN = .9; // galaxy disc tilt toward the viewer

function matches(s: EventStar, f: Filter) {
  return f === "all" || (f === "upcoming" ? s.when === "upcoming" : f === "past" ? s.when === "past" && !s.lecture : s.lecture);
}

function when(s: EventStar, today: string) {
  if (!s.date) return "온라인 상시";
  if (s.date.length === 4) return s.date + "년";
  const fmt = (d: string) => d.replaceAll("-", ".");
  return s.until && s.until !== s.date ? `${fmt(s.date)} – ${fmt(s.until).slice(5)}` : fmt(s.date) + (s.date === today ? " (오늘)" : "");
}

function dday(s: EventStar, today: string) {
  if (s.when !== "upcoming" || s.date.length !== 10) return "";
  const days = Math.round((Date.parse(s.date) - Date.parse(today)) / 864e5);
  return days > 0 ? `D-${days}` : (s.until ?? s.date) >= today ? "진행 중" : "";
}

type Dust = V3 & { c: number; s: number };
type Placed = { star: EventStar; at: V3; color: string };

export default function Galaxy({ stars, today }: { stars: EventStar[]; today: string }) {
  const space = useRef<Space | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [picked, setPicked] = useState<string>();
  const live = useRef({ filter, picked });
  useLayoutEffect(() => { live.current = { filter, picked }; });
  const spin = useRef({ angle: 0, speed: 1 });
  const [lit] = useState(() => easer(.4));

  // Newest at the core ("지금"), older records further out along the arms.
  const ordered = useMemo(() => [...stars].sort((a, b) => (b.date || "0").localeCompare(a.date || "0")), [stars]);
  const placed = useMemo<Placed[]>(() => ordered.map((star, i) => {
    const r = .2 + .72 * (i + .5) / ordered.length;
    const arm = i % 2 ? Math.PI : 0;
    const a = arm + 4.1 * Math.log(1 + r * 2.1);
    return { star, at: { x: r * Math.cos(a), y: 0, z: r * Math.sin(a) },
      color: star.when === "upcoming" ? tone.upcoming : star.kind === "record" ? tone.record : tone.site };
  }), [ordered]);

  const dust = useMemo<Dust[]>(() => {
    const rnd = seeded(5300);
    const jitter = () => rnd() + rnd() + rnd() - 1.5;
    return Array.from({ length: 3800 }, (_, i) => {
      const r = rnd() ** 1.1;
      const a = (i % 2) * Math.PI + 4.1 * Math.log(1 + r * 2.1) + jitter() * (i % 5 ? .3 : 1.5);
      const radius = r + jitter() * .05;
      return { x: radius * Math.cos(a), y: jitter() * (.03 + .14 * (1 - r) ** 5), z: radius * Math.sin(a),
        c: r < .16 ? 2 : rnd() < r * .5 ? 3 : i % 2, s: .6 + rnd() ** 8 * 2.2 };
    });
  }, []);
  const colors = ["#eda16c", "#ffce87", "#fff0e2", "#b98cff"];

  const shown = ordered.filter(s => matches(s, filter));
  const current = placed.find(p => p.star.key === picked);
  const years = [...new Set(shown.map(s => s.date.slice(0, 4) || "상시"))];

  // Rotate a disc point by the galaxy's own spin, then lean the disc toward the viewer.
  function world(p: V3, angle: number): V3 {
    const c = Math.cos(angle), s = Math.sin(angle);
    const x = p.x * c - p.z * s, z = p.x * s + p.z * c;
    const cl = Math.cos(LEAN * .35), sl = Math.sin(LEAN * .35);
    return { x, y: p.y * cl - z * sl, z: p.y * sl + z * cl };
  }

  function pick(key?: string) {
    setPicked(key);
    const p = placed.find(x => x.star.key === key);
    spin.current.speed = p ? 0 : 1;
    space.current?.focus(p ? world(p.at, spin.current.angle) : null, 1.9);
  }

  function draw(f: Frame) {
    const { filter: flt, picked: sel } = live.current;
    const ctx = f.ctx;
    const sp = spin.current;
    // arms wind outward with increasing angle, so the disc turns the other way: the tips trail
    if (!f.reduced) sp.angle -= f.dt * .05 * sp.speed;
    const angle = sp.angle;

    for (const d of dust) {
      const q = f.project(world(d, angle));
      if (!q.visible) continue;
      ctx.globalAlpha = Math.min(1, .62 + q.depth * .25);
      ctx.fillStyle = colors[d.c];
      const size = d.s * Math.sqrt(q.scale);
      if (d.s > 2.3) f.glow(colors[d.c], q.x, q.y, size * 3.2, .8);
      else ctx.fillRect(q.x, q.y, size, size);
    }
    const centre = f.project({ x: 0, y: 0, z: 0 });
    f.glow("#ffe3b8", centre.x, centre.y, 60 * centre.scale, .55);
    f.glow("#fff6ea", centre.x, centre.y, 22 * centre.scale, .95);
    f.place("now", centre, .2);

    const k = f.reduced ? 1 : 1 - Math.exp(-f.dt / .3);
    for (const p of placed) {
      const on = matches(p.star, flt);
      const goal = sel === p.star.key ? 1.2 : !on ? .08 : sel ? .35 : p.star.when === "upcoming" ? .95 : .6;
      const glow = lit.to(p.star.key, goal, k);
      const q = f.project(world(p.at, angle));
      // a thin line down to the disc marks where each star sits in time
      f.fibre(centre, q, p.color, .06 * glow, .6, .22);
      f.glow(p.color, q.x, q.y, (10 + 18 * glow) * q.scale, Math.min(1, .3 + .7 * glow));
      if (p.star.when === "upcoming" && on && !f.reduced) {
        const wave = (f.t * .6 + p.at.x) % 1;
        ctx.globalAlpha = .6 * (1 - wave) * glow;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(q.x, q.y, (8 + 30 * wave) * q.scale, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (sel === p.star.key) {
        ctx.globalAlpha = .8;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(q.x, q.y, 26 * q.scale, 0, Math.PI * 2);
        ctx.stroke();
      }
      f.place(p.star.key, q, sel === p.star.key ? .6 : on ? (p.star.when === "upcoming" ? .3 : 0) : -.5);
    }
  }

  const pins = <>
    <div data-pin="now" className={own.now} aria-hidden="true"><span>지금</span></div>
    {placed.map(p => <button key={p.star.key} type="button" data-pin={p.star.key} className={styles.pin}
      aria-pressed={picked === p.star.key} data-dim={!matches(p.star, filter)} data-hot={p.star.when === "upcoming"}
      style={{ "--tone": p.color } as React.CSSProperties}
      aria-label={`${p.star.name} · ${when(p.star, today)}`} onClick={() => pick(picked === p.star.key ? undefined : p.star.key)}>
      <span>{p.star.name}<small>{dday(p.star, today) || when(p.star, today)}</small></span>
    </button>)}
  </>;

  const panel = current ? (
    <div className={styles.section}>
      <button type="button" className={styles.back} onClick={() => pick(undefined)}>← 은하 전체 보기</button>
      {current.star.poster && <div className={own.poster} style={{ "--tone": current.color } as React.CSSProperties}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={current.star.poster} alt={`${current.star.name} 포스터`} loading="lazy" />
      </div>}
      <p className={styles.eyebrow} style={{ color: current.color }}>
        {current.star.when === "upcoming" ? `다가오는 행사 ${dday(current.star, today)}` : current.star.kind === "record" ? (current.star.lecture ? "강의·강연 기록" : "참여 기록") : "지난 행사"}
      </p>
      <h2 className={styles.heading}>{current.star.name}</h2>
      <dl className={own.facts}>
        <div><dt>일시</dt><dd>{when(current.star, today)}</dd></div>
        {current.star.place && <div><dt>장소</dt><dd>{current.star.place}</dd></div>}
        {current.star.mentors.length > 0 && <div><dt>함께한 멘토</dt><dd>{current.star.mentors.join(", ")}</dd></div>}
      </dl>
      <p className={styles.lead}>{current.star.line}</p>
      {current.star.external
        ? <a className={styles.cta} href={current.star.href} target="_blank" rel="noopener noreferrer">{current.star.linkLabel} <span aria-hidden="true">↗</span></a>
        : <Link className={styles.cta} href={current.star.href}>{current.star.linkLabel} <span aria-hidden="true">→</span></Link>}
      <Link className={styles.ghost} href="/universe/mentor">이 행사의 멘토를 3D로 만나기 <span aria-hidden="true">→</span></Link>
    </div>
  ) : (
    <>
      <div className={styles.section}>
        <p className={styles.eyebrow}>GALAXY · 행사·교육</p>
        <h2 className={styles.heading}>가운데가 지금, 바깥으로 갈수록 지난 기록이에요</h2>
        <p className={styles.lead}>금빛으로 맥박치는 별이 다가오는 행사예요. 별을 누르면 행사 내용을 볼 수 있어요.</p>
        <div className={styles.chips} role="group" aria-label="행사 거르기">
          {filters.map(x => <button key={x.id} type="button" className={styles.chip} aria-pressed={filter === x.id}
            onClick={() => { setFilter(x.id); space.current?.touch(); }}>
            {x.label} <i>{ordered.filter(s => matches(s, x.id)).length}</i>
          </button>)}
        </div>
      </div>
      <div className={styles.section}>
        {!shown.length && <p className={styles.lead}>아직 이 분류의 행사가 없어요. 새 행사가 열리면 이곳에 별이 생겨요.</p>}
        {years.map(y => <div key={y} className={own.year}>
          <p className={own.yearLabel}>{y}</p>
          <div className={styles.list}>
            {shown.filter(s => (s.date.slice(0, 4) || "상시") === y).map(s => {
              const color = s.when === "upcoming" ? tone.upcoming : s.kind === "record" ? tone.record : tone.site;
              return <button key={s.key} type="button" className={styles.row} onClick={() => pick(s.key)}
                style={{ "--tone": color } as React.CSSProperties}>
                <span className={own.dot} aria-hidden="true" />
                <span><b>{s.name}</b><small>{when(s, today)} · {s.line}</small></span>
                <em>{dday(s, today) || (s.kind === "record" ? "기록" : "→")}</em>
              </button>;
            })}
          </div>
        </div>)}
      </div>
    </>
  );

  const next = ordered.find(s => s.when === "upcoming");
  return <WorldFrame id="event" onSpace={s => { space.current = s; }} draw={draw} pins={pins} pinsKey={placed.map(p => p.star.key).join()} panel={panel}
    peek={current ? current.star.name : next ? `다가오는 행사 · ${next.name} ${dday(next, today)}` : `행사·강의 ${ordered.length}개`}
    focus={picked} onBackground={() => picked && pick(undefined)} fit={.9} pitch={.62} yaw={.2} spin={.02}
    intro="창업 행사와 강의가 별이 되어 은하를 이룹니다. 드래그하면 은하를 기울여 볼 수 있어요." />;
}
