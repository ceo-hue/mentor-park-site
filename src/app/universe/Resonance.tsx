"use client";

import { Orb } from "@/components/ui/Orb";
import { useLoginView } from "@/components/member/LoginLink";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { context, pmfQuestions } from "@/app/support/journey";
import { useCollections } from "@/app/onair/collections";
import { useMyPosts } from "@/app/pmf/useShowroom";
import { STATUS } from "@/lib/pmf/showroom";
import WorldFrame from "./WorldFrame";
import { seeded, type Frame, type Space, type V3 } from "./space";
import styles from "./world.module.css";
import own from "./resonance.module.css";

const levels = ["아직 모름", "짐작만 있어요", "몇 명에게 들었어요", "반복해서 확인했어요"];
const short = ["상황과 원하는 결과", "지금 쓰는 방법", "바꿀 이유"];
const advice = [
  "최근에 그 문제를 겪은 고객 5명에게, 그 순간 무엇을 하려 했고 무엇을 얻고 싶었는지 구체적으로 물어보세요.",
  "고객이 지금 쓰는 방법과 거기에 드는 시간·비용을 기록해 보세요. 바꿀 이유는 그 불편에서 나옵니다.",
  "우리 제품으로 무엇이 달라지는지 한 문장으로 쓰고, 고객이 실제로 바꾸는지 작은 실험으로 확인해 보세요.",
];
const stagesOf = [
  { name: "탐색", line: "두 고리가 아직 멀리 떨어져 있어요. 고객의 상황부터 선명하게 그려 볼 때예요." },
  { name: "가설", line: "고리가 서로를 향해 다가가고 있어요. 고객이 지금 쓰는 대안을 확인할 때예요." },
  { name: "공명 시작", line: "고리가 맞물리기 시작했어요. 고객이 기존 선택을 바꾸는지 검증할 때예요." },
  { name: "강한 공명", line: "고객과 제품이 단단히 맞물렸어요. 같은 반응이 반복되는지 넓혀서 확인해 보세요." },
];
const CUSTOMER = "#a98bff", PRODUCT = "#f49cf6", WAVE = "#ffd7fb", HAZE = ["#6f4dff", "#d352d8"];

type Ring = { lines: { t: number; b: number }[][]; dust: { t: number; b: number; out: number; s: number }[] };

/** Fibres wind round the ring in both directions, so they weave a shimmering net like the wave shell of the workspace. */
function torus(seed: number): Ring {
  const rnd = seeded(seed);
  const lines = Array.from({ length: 40 }, (_, i) => {
    const side = i % 2 ? 1 : -1, phase = Math.PI * 2 * i / 40;
    return Array.from({ length: 73 }, (_, j) => {
      const t = j / 72 * Math.PI * 2;
      return { t, b: side * 2 * t + phase };
    });
  });
  const dust = Array.from({ length: 1000 }, () => ({
    t: rnd() * Math.PI * 2, b: rnd() * Math.PI * 2, out: rnd() < .72 ? 1 : 1 + rnd() ** 3 * 1.5, s: .7 + rnd() ** 7 * 2.4,
  }));
  return { lines, dust };
}
/** a point on the ring: the tube breathes and ripples as the wave runs round it */
function onRing(t: number, b: number, out: number, wave: number): V3 {
  const tube = .145 * out * (1 + .11 * Math.sin(5 * t + wave) + .09 * Math.sin(3 * b - wave * 1.3));
  const r = .5 + tube * Math.cos(b);
  return { x: r * Math.cos(t), y: r * Math.sin(t), z: tube * Math.sin(b) };
}

export default function Resonance({ mentor, ideas = [] }: { mentor: string; ideas?: { id: string; title: string }[] }) {
  const space = useRef<Space | null>(null);
  // 개인 공간: 내가 올린 아이디어와 광장에서 하트한 아이디어
  const myPosts = useMyPosts();
  const { member, liked } = useCollections();
  const hearted = ideas.filter(i => liked.includes("idea:" + i.id));
  const [answers, setAnswers] = useState<number[]>([-1, -1, -1]);
  useLoginView("pmf",answers,saved=>{
    if (Array.isArray(saved) && saved.length===3 && saved.every(n=>Number.isInteger(n) && n>=-1 && n<=3)) setAnswers(saved);
  });
  const live = useRef({ answers, fit: 0 });
  const rings = useMemo(() => [torus(11), torus(29)], []);

  const done = answers.filter(a => a >= 0).length;
  const fit = answers.reduce((s, a) => s + Math.max(0, a), 0) / 9;
  const pct = Math.round(fit * 100);
  const stage = stagesOf[fit >= 1 ? 3 : fit >= .67 ? 2 : fit >= .34 ? 1 : 0];
  const weakest = answers.reduce((w, a, i) => (a < answers[w] ? i : w), 0);
  useLayoutEffect(() => { live.current.answers = answers; });

  function answer(q: number, level: number) {
    setAnswers(a => a.map((v, i) => (i === q ? (v === level ? -1 : level) : v)));
    space.current?.touch();
  }

  function draw(f: Frame) {
    const st = live.current;
    const target = st.answers.reduce((s, a) => s + Math.max(0, a), 0) / 9;
    st.fit += (target - st.fit) * (f.reduced ? 1 : 1 - Math.exp(-f.dt / .7));
    const e = st.fit * st.fit * (3 - 2 * st.fit);
    const ctx = f.ctx;
    const sep = 1.05 - .77 * e;            // ring centres move together…
    const link = e * Math.PI / 2;          // …and the product ring turns until they interlock
    const cl = Math.cos(link), sl = Math.sin(link);
    const wob = f.reduced ? 0 : .05 * Math.sin(f.t * .7);
    const place = [
      (p: V3): V3 => ({ x: p.x - sep, y: p.y + wob, z: p.z }),
      (p: V3): V3 => ({ x: p.x + sep, y: p.y * cl - p.z * sl - wob, z: p.y * sl + p.z * cl }),
    ];
    const tones = [CUSTOMER, PRODUCT];

    const wave = f.t * 1.1;
    // Each ring floats in its own light.
    rings.forEach((_, r) => {
      const c = f.project(place[r]({ x: 0, y: 0, z: 0 }));
      f.haze(HAZE[r], c.x, c.y, .98 * f.unit * c.scale, .3 + .12 * e);
    });
    rings.forEach((ring, r) => {
      const turn = r ? -wave : wave;
      ctx.strokeStyle = tones[r];
      ctx.lineWidth = .75 * f.grain;
      // Nearer stretches of the fibres shine brighter, so the tube reads as round: four layers, one stroke each.
      const layers = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
      ring.lines.forEach((line, n) => {
        if (f.light && n % 4 > 1) return;
        const pts = line.map(p => f.project(place[r](onRing(p.t, p.b, 1, turn))));
        for (let from = 0; from < 72; from += 6) {
          const path = layers[Math.min(3, Math.max(0, Math.floor((pts[from + 3].depth + .3) / .15)))];
          path.moveTo(pts[from].x, pts[from].y);
          for (let i = from + 1; i <= from + 6; i++) path.lineTo(pts[i].x, pts[i].y);
        }
      });
      layers.forEach((path, i) => {
        ctx.globalAlpha = .2 + .13 * i + .1 * e;
        ctx.stroke(path);
      });
      ring.dust.forEach((d, n) => {
        if (f.light && n % 2) return;
        const q = f.project(place[r](onRing(d.t + turn * .06, d.b, d.out, turn)));
        const size = d.s * f.grain;
        if (size > 2.4) f.glow(tones[r], q.x, q.y, size * 2.6, .8);
        else {
          ctx.globalAlpha = Math.min(1, Math.max(.2, .7 + q.depth * .5));
          ctx.fillStyle = n % 5 ? tones[r] : WAVE;
          ctx.fillRect(q.x, q.y, size, size);
        }
      });
      // beads of light running round each ring, each with a short tail
      if (!f.reduced) for (let b = 0; b < 3; b++) for (let tail = 0; tail < 5; tail++) {
        const t = (f.t * (.12 + .1 * e) + b / 3 - tail * .008) * (r ? -1 : 1) * Math.PI * 2;
        const q = f.project(place[r]({ x: .5 * Math.cos(t), y: .5 * Math.sin(t), z: 0 }));
        f.glow(tones[r], q.x, q.y, (15 - tail * 2.2) * f.grain * q.scale, .95 - tail * .18);
      }
    });

    // Waves already reach from the customer to the product, and grow stronger as they meet.
    ctx.lineWidth = .8 * f.grain;
    ctx.strokeStyle = WAVE;
    const span = Math.max(.12, sep - .5);
    for (let w = 0; w < 9; w++) {
      ctx.globalAlpha = (.42 + .3 * e) * (1 - Math.abs(w - 4) * .16);
      ctx.beginPath();
      for (let i = 0; i <= 40; i++) {
        const u = i / 40 * 2 - 1;
        const swell = (1 - u * u) * (.075 + .08 * e);
        const q = f.project({ x: u * span, y: (w - 4) * .022 * (1 + 2.2 * u * u) + swell * Math.sin(u * 9 + w * .7 - wave * 2), z: swell * Math.cos(u * 7 + w - wave * 2) });
        ctx.lineTo(q.x, q.y);
      }
      ctx.stroke();
    }

    // Interference: waves bloom between the rings as they come together.
    const mid = f.project({ x: 0, y: 0, z: 0 });
    f.glow(WAVE, mid.x, mid.y, (20 + 90 * e) * mid.scale, .15 + .6 * e);
    if (!f.reduced && e > .05) for (let w = 0; w < 4; w++) {
      const k = (f.t * .45 + w / 4) % 1;
      ctx.globalAlpha = (1 - k) * .55 * e;
      ctx.strokeStyle = WAVE;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(mid.x, mid.y, (10 + 120 * k) * mid.scale, (6 + 70 * k) * mid.scale, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // The three questions sit on the customer ring, the bridge and the product ring.
    const spots = [
      f.project(place[0]({ x: -.5, y: .32, z: 0 })),
      f.project({ x: 0, y: .72 - .3 * e, z: 0 }),
      f.project(place[1]({ x: .5, y: .32, z: 0 })),
    ];
    spots.forEach((p, i) => {
      const level = st.answers[i];
      const lit = level < 0 ? .15 : (level + 1) / 4;
      f.glow(i === 0 ? CUSTOMER : i === 2 ? PRODUCT : WAVE, p.x, p.y, (10 + 16 * lit) * p.scale, .35 + .65 * lit);
      f.place("q" + i, p, level >= 0 ? .4 : 0);
    });
    f.place("customer", f.project(place[0]({ x: -.62, y: -.55, z: 0 })), .1);
    f.place("product", f.project(place[1]({ x: .62, y: -.55, z: 0 })), .1);
  }

  const pins = <>
    <div data-pin="customer" className={own.ringTag} style={{ "--tone": CUSTOMER } as React.CSSProperties} aria-hidden="true"><span>고객</span></div>
    <div data-pin="product" className={own.ringTag} style={{ "--tone": PRODUCT } as React.CSSProperties} aria-hidden="true"><span>제품</span></div>
    {short.map((label, i) => <button key={i} type="button" data-pin={"q" + i} className={styles.pin}
      aria-label={`질문 ${i + 1}: ${label}로 이동`} data-hot={answers[i] >= 0}
      onClick={() => document.getElementById("pmf-q" + i)?.scrollIntoView({ behavior: "smooth", block: "center" })}>
      <span>{i + 1}. {label}<small>{answers[i] >= 0 ? levels[answers[i]] : "답하기"}</small></span>
    </button>)}
  </>;

  const panel = <>
    {member && <div className={styles.section}>
      <p className={styles.eyebrow} style={{ color: "#ff8fb1" }}>MY RESONANCE · 내 PMF</p>
      {myPosts?.posts.length || hearted.length ? <div className={styles.list}>
        {myPosts?.posts.map(p => <Link key={p.id} className={styles.row} href={p.status === "public" ? `/pmf/${p.id}` : `/pmf/new?edit=${p.id}`}>
          <span><b>{p.title}</b><small>내가 올린 아이디어 · v{p.version}</small></span>
          <em className={own.mineTag}>{STATUS[p.status]}</em>
        </Link>)}
        {hearted.map(i => <Link key={i.id} className={styles.row} href={`/pmf/${i.id}`}>
          <span><b>{i.title}</b><small>광장에서 담은 아이디어</small></span>
          <em className={own.mineTag}>♥ 관심</em>
        </Link>)}
      </div> : <p className={styles.lead}>아이디어를 올리거나 PMF 쇼룸에서 하트를 누르면 여기에 모여요.</p>}
      <Link className={styles.ghost} href={myPosts?.posts.length ? "/onair?tab=pmf" : "/pmf/new"}>
        {myPosts?.posts.length ? "PMF 쇼룸 둘러보기" : "아이디어 올리기"} <span aria-hidden="true">→</span>
      </Link>
    </div>}
    <div className={styles.section}>
      <p className={styles.eyebrow}>RESONANCE · PMF 자가 진단</p>
      <h2 className={styles.heading}>고객과 제품은 얼마나 맞물려 있나요?</h2>
      <p className={styles.lead}>세 질문에 지금의 확신만큼 답해 보세요. 답할수록 두 고리가 다가가 맞물립니다.</p>
    </div>
    {pmfQuestions.map((q, i) => <div key={i} id={"pmf-q" + i} className={styles.section}>
      <p className={styles.eyebrow}>질문 {i + 1} · {short[i]}</p>
      <p className={own.question}>{q}</p>
      <div className={own.scale} data-fx="wave" role="radiogroup" aria-label={`질문 ${i + 1} 확신 정도`}>
        {levels.map((l, n) => <button key={l} type="button" role="radio" aria-checked={answers[i] === n}
          className={own.step} data-on={answers[i] >= n} onClick={() => answer(i, n)}>
          <i aria-hidden="true" />{l}
        </button>)}
      </div>
    </div>)}
    <div className={styles.section} aria-live="polite">
      <div className={own.result}>
        <div className={own.meter} style={{ "--fit": pct + "%" } as React.CSSProperties}>
          <b>{pct}<small>%</small></b><span>공명도</span>
        </div>
        <div>
          <p className={styles.eyebrow}>{done < 3 ? `${done}/3 답함` : "진단 결과"}</p>
          <h3 className={own.stage}>{stage.name}</h3>
          <p className={own.line}>{stage.line}</p>
        </div>
      </div>
      {done === 3 && <>
        <p className={own.tip}><b>다음 한 걸음 · {short[weakest]}</b>{advice[weakest]}</p>
        <Link className={styles.cta} href={`/mentoring/mentors/${mentor}/inquiry`} onClick={() => { context.question = weakest; }}>
          이 질문으로 멘토와 상의하기<Orb />
        </Link>
      </>}
      <p className={styles.note}>답은 이 화면에만 머물고 어디에도 저장되지 않아요.</p>
    </div>
  </>;

  return <WorldFrame id="pmf" onSpace={s => { space.current = s; }} draw={draw} pins={pins} pinsKey="pmf" panel={panel}
    peek={done ? `공명도 ${pct}% · ${stage.name}` : "세 질문에 답해 보세요"} fit={1.05} fitX={2.15} pitch={.18} yaw={.25} spin={.04}
    intro="왼쪽 고리는 고객, 오른쪽 고리는 제품이에요. 고객이 제품을 선택하는 이유가 선명할수록 두 고리가 맞물립니다." />;
}
