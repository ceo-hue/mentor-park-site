"use client";

import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { drafts } from "@/app/support/journey";
import { worlds } from "@/app/support/worlds";
import WorldFrame from "./WorldFrame";
import { easer, type Frame, type Space, type V3 } from "./space";
import styles from "./world.module.css";
import own from "./core.module.css";

/** What each module covers. Wording follows the site's three specialties and the PSST lecture. */
const modules: Record<string, { tone: string; items: string[]; slot: V3 }> = {
  "PMF·고객 검증": { tone: "#6fffe1", items: ["검증할 고객 가설 정리", "고객 인터뷰 질문 설계", "첫 실험과 기록할 행동 정하기"], slot: { x: -1, y: -1, z: 1 } },
  "IR·투자 유치": { tone: "#ffd48a", items: ["피치덱 구조와 근거 점검", "투자자 예상 질문 대비", "발표 리허설과 피드백"], slot: { x: 1, y: 1, z: 1 } },
  "MVP·바이브 코딩": { tone: "#c8a6ff", items: ["첫 버전에 담을 핵심 기능 고르기", "화면 흐름 설계", "바이브 코딩으로 시제품 만들기"], slot: { x: 1, y: -1, z: -1 } },
  "사업계획서": { tone: "#8fd3ff", items: ["지원사업 양식과 평가 기준 읽기", "문제·해결의 근거 연결", "실행 계획과 예산 정리"], slot: { x: -1, y: 1, z: -1 } },
  "기타": { tone: "#d9e4ff", items: ["필요한 일을 아래에 직접 적어 주세요"], slot: { x: 0, y: 0, z: 0 } },
};
const NOTE_LIMIT = 300;
const path = worlds.project.href;

type Block = { topic: string; tone: string; slot: V3; out: V3; dots: V3[] };

function lattice(): V3[] {
  // the outer shell of a 4×4×4 grid, as unit offsets in -1..1
  const dots: V3[] = [];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let l = 0; l < 4; l++) {
    if (![i, j, l].some(n => n === 0 || n === 3)) continue;
    dots.push({ x: i / 1.5 - 1, y: j / 1.5 - 1, z: l / 1.5 - 1 });
  }
  return dots;
}

export default function Core({ stages, topics }: { stages: string[]; topics: string[] }) {
  const space = useRef<Space | null>(null);
  const [stage, setStage] = useState<string>();
  const [chosen, setChosen] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const live = useRef({ stage, chosen, note });
  const [travel] = useState(() => easer(0));
  useLayoutEffect(() => { live.current = { stage, chosen, note }; });

  const blocks = useMemo<Block[]>(() => {
    const dots = lattice();
    const real = topics.filter(t => t !== "기타");
    return topics.map(topic => {
      const m = modules[topic] ?? modules["기타"];
      const i = real.indexOf(topic);
      const a = i < 0 ? Math.PI * 1.5 : i / real.length * Math.PI * 2 + .4;
      const out = i < 0 ? { x: 0, y: -1.55, z: 0 } : { x: Math.cos(a) * 1.75, y: .25 * Math.sin(a * 2), z: Math.sin(a) * 1.75 };
      return { topic, tone: m.tone, slot: { x: m.slot.x * .5, y: m.slot.y * .5, z: m.slot.z * .5 }, out, dots };
    });
  }, [topics]);

  const score = (stage ? 35 : 0) + Math.min(45, chosen.length * 25) + (note.trim().length >= 10 ? 20 : 0);
  const ready = !!stage && chosen.length > 0;
  const summary = [
    "3D 프로젝트 설계도",
    `· 현재 단계: ${stage ?? "-"}`,
    `· 함께 만들 모듈: ${chosen.join(", ") || "-"}`,
    ...chosen.flatMap(t => (modules[t]?.items ?? []).filter(() => t !== "기타").map(item => `   - ${item}`)),
    note.trim() && `· 가장 막히는 일: ${note.trim()}`,
  ].filter(Boolean).join("\n");

  function toggle(topic: string) {
    setChosen(c => c.includes(topic) ? c.filter(t => t !== topic) : [...c, topic]);
    space.current?.touch();
  }

  function draw(f: Frame) {
    const { stage: st, chosen: on, note: text } = live.current;
    const ctx = f.ctx;
    const k = f.reduced ? 1 : 1 - Math.exp(-f.dt / .5);
    const fill = (st ? .35 : 0) + Math.min(.45, on.length * .25) + (text.trim().length >= 10 ? .2 : 0);

    // Frame of the finished project: a faint cube with bright corners.
    const half = .82;
    const corners = [-1, 1].flatMap(x => [-1, 1].flatMap(y => [-1, 1].map(z => ({ x: x * half, y: y * half, z: z * half }))));
    const pc = corners.map(c => f.project(c));
    for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) {
      const diff = (["x", "y", "z"] as const).filter(a => corners[i][a] !== corners[j][a]).length;
      if (diff === 1) f.fibre(pc[i], pc[j], "#9abaff", .14 + .3 * fill, .8);
    }
    pc.forEach(p => f.glow("#9abaff", p.x, p.y, 7 * p.scale, .4 + .5 * fill));

    // Stage ring: rises with the stage the founder picked.
    const idx = st ? stages.indexOf(st) : -1;
    const level = idx < 0 ? -half - .25 : st === "기타" ? 0 : -half + (idx / Math.max(1, stages.length - 2)) * half * 2;
    ctx.strokeStyle = "#9af8ea";
    ctx.lineWidth = 1.3;
    ctx.globalAlpha = st ? .65 : .18;
    ctx.beginPath();
    for (let a = 0; a <= 64; a++) {
      const t = a / 64 * Math.PI * 2;
      const q = f.project({ x: Math.cos(t) * 1.12, y: level, z: Math.sin(t) * 1.12 });
      if (a) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y);
    }
    ctx.stroke();
    const tag = f.project({ x: 1.12, y: level, z: 0 });
    if (st && !f.reduced) {
      const spin = (f.t * .35) % 1 * Math.PI * 2;
      const q = f.project({ x: Math.cos(spin) * 1.12, y: level, z: Math.sin(spin) * 1.12 });
      f.glow("#9af8ea", q.x, q.y, 10 * q.scale, .9);
    }
    f.place("stage", tag, st ? .4 : 0);

    // Modules fly from their orbit into the cube when chosen.
    const centre = f.project({ x: 0, y: 0, z: 0 });
    for (const b of blocks) {
      const want = on.includes(b.topic) ? 1 : 0;
      const kk = travel.to(b.topic, want, k);
      const e = kk * kk * (3 - 2 * kk);
      const idle = f.reduced ? 0 : (1 - e) * .06 * Math.sin(f.t * 1.3 + b.out.x);
      const at = { x: b.out.x + (b.slot.x - b.out.x) * e, y: b.out.y + (b.slot.y - b.out.y) * e + idle, z: b.out.z + (b.slot.z - b.out.z) * e };
      const size = (b.topic === "기타" ? .16 : .3) * (1 - .15 * e);
      const turn = (1 - e) * f.t * .6;
      const ct = Math.cos(turn), stt = Math.sin(turn);
      ctx.fillStyle = b.tone;
      for (const d of b.dots) {
        const q = f.project({ x: at.x + (d.x * ct - d.z * stt) * size, y: at.y + d.y * size, z: at.z + (d.x * stt + d.z * ct) * size });
        const corner = Math.abs(d.x) + Math.abs(d.y) + Math.abs(d.z) > 2.9;
        ctx.globalAlpha = .3 + .65 * e;
        if (corner) f.glow(b.tone, q.x, q.y, (4 + 4 * e) * q.scale, .5 + .5 * e);
        else ctx.fillRect(q.x, q.y, 1.6, 1.6);
      }
      const p = f.project(at);
      f.glow(b.tone, p.x, p.y, (16 + 26 * e) * p.scale, .25 + .45 * e);
      if (e > .05) {
        f.fibre(centre, p, b.tone, .5 * e, 1.1, .1);
        if (!f.reduced) {
          const q = f.along(centre, p, (f.t * .5 + b.out.z) % 1, .1);
          f.glow(b.tone, q.x, q.y, 8 * p.scale, e);
        }
      }
      f.place(b.topic, p, e * .5);
    }

    // The core brightens as the plan comes together.
    const beat = f.reduced ? 1 : 1 + .1 * Math.sin(f.t * 2.4);
    f.glow("#e9f1ff", centre.x, centre.y, (18 + 30 * fill) * centre.scale * beat, .55 + .45 * fill);
    f.glow("#9abaff", centre.x, centre.y, (50 + 80 * fill) * centre.scale, .18 + .3 * fill);
    f.place("core", centre, .2);
  }

  const pins = <>
    <div data-pin="core" className={own.core} aria-hidden="true"><span>CORE {score}%</span></div>
    <div data-pin="stage" className={own.ring} aria-hidden="true"><span>{stage ?? "현재 단계"}</span></div>
    {blocks.map(b => <button key={b.topic} type="button" data-pin={b.topic} className={styles.pin}
      aria-pressed={chosen.includes(b.topic)} aria-label={`${b.topic} 모듈 ${chosen.includes(b.topic) ? "빼기" : "넣기"}`}
      style={{ "--tone": b.tone } as CSSProperties} onClick={() => toggle(b.topic)}>
      <span>{b.topic}<small>{chosen.includes(b.topic) ? "설계에 넣음" : "눌러서 넣기"}</small></span>
    </button>)}
  </>;

  const panel = <>
    <div className={styles.section}>
      <p className={styles.eyebrow}>CORE · 프로젝트 설계</p>
      <h2 className={styles.heading}>필요한 일을 모아 프로젝트를 설계해 보세요</h2>
      <div className={own.meter} aria-label={`설계 완성도 ${score}%`}>
        <span style={{ width: score + "%" }} />
      </div>
      <p className={styles.note}>설계 완성도 {score}% · 단계와 모듈을 고르면 문의할 수 있어요.</p>
    </div>
    <div className={styles.section}>
      <p className={styles.eyebrow}>1 · 지금 어느 단계인가요?</p>
      <div className={styles.chips} role="radiogroup" aria-label="현재 단계">
        {stages.map(s => <button key={s} type="button" role="radio" aria-checked={stage === s}
          className={styles.chip} onClick={() => { setStage(stage === s ? undefined : s); space.current?.touch(); }}>{s}</button>)}
      </div>
    </div>
    <div className={styles.section}>
      <p className={styles.eyebrow}>2 · 함께 만들 모듈 (여러 개)</p>
      <div className={own.modules}>
        {topics.map(t => {
          const m = modules[t] ?? modules["기타"];
          const on = chosen.includes(t);
          return <button key={t} type="button" className={own.module} aria-pressed={on}
            style={{ "--tone": m.tone } as CSSProperties} onClick={() => toggle(t)}>
            <b><i aria-hidden="true" />{t}<em>{on ? "넣음 ✓" : "＋"}</em></b>
            {on && <ul>{m.items.map(item => <li key={item}>{item}</li>)}</ul>}
          </button>;
        })}
      </div>
    </div>
    <div className={styles.section}>
      <label className={styles.eyebrow} htmlFor="core-note">3 · 가장 막히는 일 한 줄 (선택)</label>
      <textarea id="core-note" className={own.note} maxLength={NOTE_LIMIT} rows={3} value={note}
        placeholder="예: 고객 인터뷰를 했는데 무엇을 만들어야 할지 모르겠어요"
        onChange={e => { setNote(e.target.value); space.current?.touch(); }} />
      <p className={styles.note}>{note.length}/{NOTE_LIMIT} · 이름·연락처는 다음 화면에서 받아요.</p>
    </div>
    <div className={styles.section}>
      <p className={styles.eyebrow}>설계도 미리 보기</p>
      <pre className={own.blueprint}>{summary}</pre>
      <Link href={path} className={styles.cta} aria-disabled={!ready} tabIndex={ready ? undefined : -1}
        onClick={e => {
          if (!ready) { e.preventDefault(); return; }
          const saved = drafts.get(path) ?? new Map<string, string[]>();
          const before = saved.get("message")?.[0] ?? "";
          saved.set("stage", [stage!]);
          saved.set("topics", chosen);
          saved.set("message", [before.includes("3D 프로젝트 설계도") ? before.replace(/3D 프로젝트 설계도[\s\S]*?(\n\n|$)/, summary + "\n\n") : [summary, before].filter(Boolean).join("\n\n")]);
          drafts.set(path, saved);
        }}>
        이 설계로 프로젝트 문의하기 <span aria-hidden="true">→</span>
      </Link>
      <p className={styles.note}>문의서에 단계·모듈·설계도가 미리 채워져요. 보내기 전에 자유롭게 고칠 수 있어요.</p>
    </div>
  </>;

  return <WorldFrame id="project" onSpace={s => { space.current = s; }} draw={draw} pins={pins} pinsKey={topics.join()} panel={panel}
    peek={ready ? `설계 완성도 ${score}% · 문의할 수 있어요` : `설계 완성도 ${score}%`} fit={1.35} fitX={2.35} pitch={.42} yaw={.7} spin={.07}
    intro="떠 있는 모듈을 누르면 큐브 안으로 들어와 프로젝트가 조립됩니다. 가운데 빛은 설계가 완성될수록 밝아져요." />;
}
