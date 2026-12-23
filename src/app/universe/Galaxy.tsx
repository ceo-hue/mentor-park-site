"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import WorldFrame from "./WorldFrame";
import { easer, seeded, type Frame, type Space, type V3 } from "./space";
import type { EventStar } from "./data";
import { CollectionLogin } from "@/components/member/MyMenu";
import { useCollections } from "@/app/onair/collections";
import { Orb } from "@/components/ui/Orb";
import { LoginLink, useLoginView } from "@/components/member/LoginLink";
import { Satellite } from "@/components/ui/toggles/Satellite";
import fx from "@/components/ui/toggles/toggles.module.css";
import styles from "./world.module.css";
import own from "./galaxy.module.css";

const filters = [
  { id: "mine", label: "내 행사" },
  { id: "all", label: "전체" },
  { id: "upcoming", label: "다가오는 행사" },
  { id: "past", label: "지난 행사" },
  { id: "lecture", label: "강의·강연" },
] as const;
type Filter = (typeof filters)[number]["id"];
const tone = { upcoming: "#ffd27a", site: "#ffe7db", record: "#cd9cff" };
const MINE = "#ff8fb1"; // 내 행사 표시 (광장의 하트 색)
const LEAN = .9; // galaxy disc tilt toward the viewer

/** 내 행사: 광장에서 하트 · 일정에 담았거나 멘토를 요청한 행사 */
type Mine = Map<string, { liked: boolean; planned: boolean; request?: string }>;

function matches(s: EventStar, f: Filter, mine: Mine) {
  if (f === "mine") return mine.has(s.key);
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

type Dust = V3 & { c: number; s: number; dim: number };
type Placed = { star: EventStar; at: V3; color: string };

export default function Galaxy({ stars, today }: { stars: EventStar[]; today: string }) {
  const space = useRef<Space | null>(null);
  // 개인 공간: 광장에서 한 활동(하트 · 일정 · 멘토 요청)을 같은 계정 저장소에서 읽는다
  const { member, liked, schedule, activity, toggle, busy, ready, loginRequired, setLoginRequired, error: syncError, refresh } = useCollections(true);
  const mine = useMemo<Mine>(() => {
    const map: Mine = new Map();
    for (const s of stars) {
      const request = activity.find(a => !a.cancelled && a.event === s.key)?.status;
      const isLiked = liked.includes("event:" + s.key), planned = schedule.includes("event:" + s.key);
      if (isLiked || planned || request) map.set(s.key, { liked: isLiked, planned, request });
    }
    return map;
  }, [stars, liked, schedule, activity]);
  const [chosen, setChosen] = useState<Filter>();
  // 로그인한 사람은 처음에 내 행사부터 (고르기 전까지)
  const filter: Filter = chosen ?? (member ? "mine" : "all");
  const [picked, setPicked] = useState<string>();
  useLoginView("Galaxy",{picked,chosen},saved=>{
    setChosen(saved.chosen);
    setPicked(saved.picked);
  });
  const live = useRef({ filter, picked, mine });
  useLayoutEffect(() => { live.current = { filter, picked, mine }; });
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

  // Two crisp arms, a thin disc between them and a round bulge, wrapped in clouds of the same colours.
  const { dust, clouds } = useMemo(() => {
    const rnd = seeded(5300);
    const jitter = () => rnd() + rnd() + rnd() - 1.5;
    const wind = (r: number) => 4.1 * Math.log(1 + r * 2.1);
    const dust: Dust[] = Array.from({ length: 6800 }, (_, i) => {
      if (i % 9 === 0) {
        const r = .24 * Math.abs(jitter()), a = rnd() * Math.PI * 2;
        return { x: r * Math.cos(a), y: jitter() * .075 * (1 - r), z: r * Math.sin(a), c: rnd() < .4 ? 2 : 1, s: .7 + rnd() ** 7 * 1.6, dim: .5 };
      }
      const loose = i % 5 === 0;
      const r = .05 + .95 * rnd() ** .74;
      const a = (i % 2) * Math.PI + wind(r) + jitter() * (loose ? 1.6 : .16 + .14 * r);
      const radius = r + jitter() * .045;
      return { x: radius * Math.cos(a), y: jitter() * (.022 + .1 * (1 - r) ** 5), z: radius * Math.sin(a),
        c: r < .16 ? 2 : rnd() < r * .62 ? 3 : i % 2, s: (loose ? .55 : .7) + rnd() ** 8 * 2.3, dim: Math.min(1, .4 + r * 1.7) };
    });
    const clouds = Array.from({ length: 54 }, (_, i) => {
      const r = .1 + .86 * (i + rnd()) / 54, a = (i % 2) * Math.PI + wind(r) + jitter() * .16;
      return { x: r * Math.cos(a), y: 0, z: r * Math.sin(a), size: .13 + .13 * rnd(), light: .2 - .1 * r,
        color: r < .34 ? "#ffb25e" : rnd() < .3 ? "#ff8fc4" : "#8f6bff" };
    });
    return { dust, clouds };
  }, []);
  const colors = ["#ffab6b", "#ffd28a", "#fff3e4", "#c39bff"];

  const shown = ordered.filter(s => matches(s, filter, mine));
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
    const { filter: flt, picked: sel, mine: own } = live.current;
    const ctx = f.ctx;
    const sp = spin.current;
    // arms wind outward with increasing angle, so the disc turns the other way: the tips trail
    if (!f.reduced) sp.angle -= f.dt * .05 * sp.speed;
    const angle = sp.angle;

    const centre = f.project({ x: 0, y: 0, z: 0 });
    f.haze("#8a5cff", centre.x, centre.y, 1.05 * f.unit, .13);
    f.haze("#ffb25e", centre.x, centre.y, .5 * f.unit, .24);
    for (const c of clouds) {
      const q = f.project(world(c, angle));
      if (q.visible) f.haze(c.color, q.x, q.y, c.size * f.unit * q.scale, c.light);
    }
    for (let i = 0; i < dust.length; i++) {
      if (f.light && i & 2) continue; // pairs, so both arms thin out alike
      const d = dust[i], q = f.project(world(d, angle));
      if (!q.visible) continue;
      const size = d.s * f.grain * Math.sqrt(q.scale);
      if (size > 2.9) f.glow(colors[d.c], q.x, q.y, size * 2.7, .85 * d.dim);
      else {
        // the packed middle would burn out to plain white
        ctx.globalAlpha = Math.min(1, .74 + q.depth * .3) * d.dim;
        ctx.fillStyle = colors[d.c];
        ctx.fillRect(q.x, q.y, size, size);
      }
    }
    f.glow("#ffcf8a", centre.x, centre.y, .4 * f.unit * centre.scale, .5);
    f.glow("#fff6ea", centre.x, centre.y, .13 * f.unit * centre.scale, .9);
    f.place("now", centre, .2);

    const k = f.reduced ? 1 : 1 - Math.exp(-f.dt / .3);
    for (const p of placed) {
      const on = matches(p.star, flt, own);
      const goal = sel === p.star.key ? 1.2 : !on ? .08 : sel ? .35 : p.star.when === "upcoming" ? .95 : .6;
      const glow = lit.to(p.star.key, goal, k);
      const q = f.project(world(p.at, angle));
      // a thin line down to the disc marks where each star sits in time
      f.fibre(centre, q, p.color, .06 * glow, .6, .22);
      const big = (11 + 19 * glow) * f.grain * q.scale;
      f.glow(p.color, q.x, q.y, big, Math.min(1, .3 + .7 * glow));
      // a fine cross of light sets an event apart from the dust
      if (on) {
        ctx.globalAlpha = .7 * glow;
        ctx.fillStyle = p.color;
        ctx.fillRect(q.x - big * .8, q.y - .5, big * 1.6, 1);
        ctx.fillRect(q.x - .5, q.y - big * .8, 1, big * 1.6);
      }
      if (p.star.when === "upcoming" && on && !f.reduced) {
        const wave = (f.t * .6 + p.at.x) % 1;
        ctx.globalAlpha = .6 * (1 - wave) * glow;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(q.x, q.y, (8 + 30 * wave) * q.scale, 0, Math.PI * 2);
        ctx.stroke();
      }
      // 내 행사: 별 둘레에 하트 색 고리
      if (own.has(p.star.key) && on) {
        ctx.globalAlpha = .9;
        ctx.strokeStyle = MINE;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.arc(q.x, q.y, 17 * q.scale, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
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
      aria-pressed={picked === p.star.key} data-dim={!matches(p.star, filter, mine)} data-hot={p.star.when === "upcoming"}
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
      {mine.get(current.star.key)?.request && <p className={own.mine}>멘토 요청 · {mine.get(current.star.key)!.request}</p>}
      <dl className={own.facts}>
        <div><dt>일시</dt><dd>{when(current.star, today)}</dd></div>
        {current.star.place && <div><dt>장소</dt><dd>{current.star.place}</dd></div>}
        {current.star.mentors.length > 0 && <div><dt>함께한 멘토</dt><dd>{current.star.mentors.join(", ")}</dd></div>}
      </dl>
      <p className={styles.lead}>{current.star.line}</p>
      {current.star.external
        ? <a className={styles.cta} href={current.star.href} target="_blank" rel="noopener noreferrer">{current.star.linkLabel}<Orb to="out" /></a>
        : <Link className={styles.cta} href={current.star.href}>{current.star.linkLabel}<Orb /></Link>}
      <button type="button" className={styles.ghost} data-fx="star" disabled={!ready || busy} aria-pressed={!!mine.get(current.star.key)?.liked}
        onClick={() => toggle("event:" + current.star.key)}>
        {mine.get(current.star.key)?.liked ? "관심 행사에서 빼기" : "관심 행사에 담기"}<span data-heart="" aria-hidden="true">{mine.get(current.star.key)?.liked ? "♥" : "♡"}</span>
      </button>
    </div>
  ) : (
    <>
      <div className={styles.section}>
        <p className={styles.eyebrow}>{filter === "mine" ? "MY GALAXY · 내 프로그램" : "GALAXY · 프로그램"}</p>
        <h2 className={styles.heading}>{filter === "mine" ? "광장에서 담고 신청한 행사가 모여요" : "가운데가 지금, 바깥으로 갈수록 지난 기록이에요"}</h2>
        <p className={styles.lead}>{filter === "mine" ? "분홍 고리가 둘린 별이 내 행사예요. 관심을 담거나 멘토를 요청하면 여기에 바로 나타나요." : "금빛으로 맥박치는 별이 다가오는 행사예요. 별을 누르면 행사 내용을 볼 수 있어요."}</p>
        <div className={`${styles.chips} ${fx.sky}`} role="group" aria-label="행사 거르기">
          {filters.map(x => <button key={x.id} type="button" className={styles.chip} aria-pressed={filter === x.id}
            onClick={() => { setChosen(x.id); space.current?.touch(); }}>
            {x.label} <i>{ordered.filter(s => matches(s, x.id, mine)).length}</i>
          </button>)}
          <Satellite at={filter} track tone="#fff" />
        </div>
      </div>
      <div className={styles.section}>
        {!shown.length && (filter === "mine"
          ? <div className={own.empty}>
              <p className={styles.lead}>{member ? "아직 담은 행사가 없어요. 광장에서 행사의 하트를 누르거나 멘토를 요청하면 여기에 모여요." : "로그인하면 광장에서 담고 신청한 행사가 여기에 모여요."}</p>
              {member === null ? <LoginLink className={styles.ghost}>로그인 <span aria-hidden="true">→</span></LoginLink>
                : <Link className={styles.ghost} href="/onair?tab=event">광장에서 행사 둘러보기 <span aria-hidden="true">→</span></Link>}
            </div>
          : <p className={styles.lead}>아직 이 분류의 행사가 없어요. 새 행사가 열리면 이곳에 별이 생겨요.</p>)}
        {years.map(y => <div key={y} className={own.year}>
          <p className={own.yearLabel}>{y}</p>
          <div className={styles.list}>
            {shown.filter(s => (s.date.slice(0, 4) || "상시") === y).map(s => {
              const color = s.when === "upcoming" ? tone.upcoming : s.kind === "record" ? tone.record : tone.site;
              return <button key={s.key} type="button" className={styles.row} onClick={() => pick(s.key)}
                style={{ "--tone": color } as React.CSSProperties}>
                <span className={own.dot} aria-hidden="true" />
                <span><b>{s.name}</b><small>{when(s, today)} · {s.line}</small></span>
                <em className={mine.has(s.key) ? own.mineTag : undefined}>{mine.get(s.key)?.request ? "신청 · " + mine.get(s.key)!.request
                  : mine.get(s.key)?.liked ? "♥ 관심" : mine.get(s.key)?.planned ? "일정" : dday(s, today) || (s.kind === "record" ? "기록" : "→")}</em>
              </button>;
            })}
          </div>
        </div>)}
      </div>
    </>
  );

  const next = ordered.find(s => s.when === "upcoming");
  return <>
    <WorldFrame id="event" onSpace={s => { space.current = s; }} draw={draw} pins={pins} pinsKey={placed.map(p => p.star.key).join()} panel={syncError ? <>{panel}<button type="button" className={styles.ghost} onClick={refresh}>{syncError} 다시 시도</button></> : panel}
    peek={current ? current.star.name : next ? `다가오는 행사 · ${next.name} ${dday(next, today)}` : `행사·강의 ${ordered.length}개`}
    focus={picked} onBackground={() => picked && pick(undefined)} fit={.9} pitch={.62} yaw={.2} spin={.02}
    intro="창업 행사와 강의가 별이 되어 은하를 이룹니다. 드래그하면 은하를 기울여 볼 수 있어요." />
    {loginRequired && <CollectionLogin onClose={() => setLoginRequired(false)} />}
  </>;
}
