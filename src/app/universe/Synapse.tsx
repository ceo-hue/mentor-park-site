"use client";

import { Orb } from "@/components/ui/Orb";
import { useLoginView } from "@/components/member/LoginLink";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { drafts } from "@/app/support/journey";
import { MentorLoginForm } from "@/app/mentoring/MentorLoginForm";
import { LoginForm } from "@/app/mentoring/MemberForms";
import { useMember } from "@/components/member/useMember";
import { CollectionLogin } from "@/components/member/MyMenu";
import { useCollections } from "@/app/onair/collections";
import WorldFrame from "./WorldFrame";
import { easer, seeded, sphere, type Frame, type Space, type V3 } from "./space";
import type { MentorNode } from "./data";
import { Constellation } from "@/components/ui/toggles/Constellation";
import fx from "@/components/ui/toggles/toggles.module.css";
import styles from "./world.module.css";
import own from "./synapse.module.css";

/** Founder needs. A mentor matches a need through their public tags, title and summary. */
const needs = [
  { id: "validate", label: "고객·아이디어 검증", hint: "내 아이디어를 고객이 정말 원할지 알고 싶어요", tone: "#6fffe1",
    words: /PMF|고객|소비자|비즈니스 ?모델|시장 진입|아이디어|검증/ },
  { id: "plan", label: "사업계획서", hint: "지원사업에 낼 사업계획서를 다듬고 싶어요", tone: "#8fd3ff",
    words: /사업계획서|창업지원사업|PSST|보육|창업 역량|창업 멘토링/ },
  { id: "invest", label: "투자·IR", hint: "투자자 앞에서 설득력 있게 발표하고 싶어요", tone: "#ffd48a",
    words: /투자|IR|피치|팁스|액셀러|심사/ },
  { id: "build", label: "MVP·AI 제품", hint: "첫 제품을 빠르게 만들어 보고 싶어요", tone: "#c8a6ff",
    words: /MVP|바이브|코딩|AI|시제품|자동화|웹앱|개발/ },
  { id: "tech", label: "기술창업", hint: "기술을 사업으로 바꾸는 길을 찾고 있어요", tone: "#7fa8ff",
    words: /기술|반도체|소부장|산학|연구|특허/ },
  { id: "brand", label: "브랜딩·마케팅", hint: "고객에게 알리고 판매를 늘리고 싶어요", tone: "#ff9ed8",
    words: /브랜딩|마케팅|뷰티|콘텐츠|판로|소비재/ },
] as const;
type Need = (typeof needs)[number]["id"];
const needOf = Object.fromEntries(needs.map(n => [n.id, n])) as Record<Need, (typeof needs)[number]>;

function affinity(m: MentorNode, need: (typeof needs)[number]) {
  const tagHits = m.tags.filter(t => need.words.test(t)).length;
  const text = need.words.test(m.title) || need.words.test(m.summary) ? 1 : 0;
  return tagHits * 2 + text;
}

type Neuron = { m: MentorNode; home: V3; tone: string; strands: V3[][]; soma: (V3 & { s: number })[]; fit: Record<Need, number> };

function grow(list: MentorNode[]): Neuron[] {
  const spots = sphere(list.length, 1);
  return list.map((m, i) => {
    const rnd = seeded(97 + i * 131);
    const fit = Object.fromEntries(needs.map(n => [n.id, affinity(m, n)])) as Record<Need, number>;
    const best = needs.reduce((a, b) => (fit[b.id] > fit[a.id] ? b : a), needs[0]);
    const home = spots[i];
    const out = Math.hypot(home.x, home.y, home.z) || 1;
    // Dendrites branch away from the centre so the founder can see every soma.
    const strands: V3[][] = [];
    for (let s = 0; s < 15; s++) {
      const a = rnd() * Math.PI * 2, b = (rnd() - .5) * 2.2;
      const dir = {
        x: home.x / out * .9 + Math.cos(a) * Math.cos(b),
        y: home.y / out * .9 + Math.sin(b),
        z: home.z / out * .9 + Math.sin(a) * Math.cos(b),
      };
      const len = .18 + rnd() ** 1.4 * .27;
      const line: V3[] = [];
      for (let k = 0; k <= 14; k++) {
        const t = k / 14 * len;
        line.push({ x: dir.x * t + Math.sin(t * 19 + s) * .012, y: dir.y * t + Math.cos(t * 17 + s) * .012, z: dir.z * t });
        if (k === 8) {
          const fork: V3[] = [];
          for (let f = 0; f <= 6; f++) {
            const u = t + f * .018;
            fork.push({ x: dir.x * u + f * .012 * Math.sin(s), y: dir.y * u - f * .014, z: dir.z * u + f * .01 * Math.cos(s) });
          }
          strands.push(fork);
        }
      }
      strands.push(line);
    }
    // the cell body: a ball of light grains, denser towards its middle
    const soma = Array.from({ length: 90 }, () => {
      const a = rnd() * Math.PI * 2, b = Math.acos(2 * rnd() - 1), r = .02 + .055 * rnd();
      return { x: r * Math.cos(a) * Math.sin(b), y: r * Math.cos(b), z: r * Math.sin(a) * Math.sin(b), s: .7 + rnd() ** 5 * 1.6 };
    });
    return { m, home, soma, tone: fit[best.id] ? best.tone : "#9fc6ff", strands, fit };
  });
}

const MINE = "#ff8fb1"; // 내 멘토 표시 (광장의 하트 색)
/** 내 멘토: 상담 일정 · 요청이 있거나 하트로 담은 멘토 */
type Mine = Map<string, { liked: boolean; status?: string; date?: string; title?: string }>;

/** 로그인해 있으면 그 관리페이지 */
type Manage = { href: string; name: string } | null;

export default function Synapse({ mentors, manage = null, logins = [] }: { mentors: MentorNode[]; manage?: Manage; logins?: { slug: string; name: string }[] }) {
  const space = useRef<Space | null>(null);
  // 멘토 로그인 창: undefined면 닫힘, ""면 멘토를 고르는 창, slug면 그 멘토로
  // 로그인 창: undefined = 닫힘, "*" = 회원 로그인(이메일), "" = 멘토 고르기, slug = 그 멘토
  const [login, setLogin] = useState<string>();
  const member = useMember();
  // 멘토 로그인 쿠키는 /mentoring 아래에서만 읽혀서, 이 화면에서는 회원 확인(/mentoring/me)으로 다시 본다
  if (!manage && member && (member.role === "mentor" || member.role === "admin")) manage = { href: member.home, name: member.name };
  const neurons = useMemo(() => grow(mentors), [mentors]);
  // 개인 공간: 광장 · 상담에서 이어진 멘토와 하트로 담은 멘토
  const { member: account, liked, activity, toggle, busy, ready, loginRequired, setLoginRequired, error: syncError, refresh } = useCollections(true);
  const mine = useMemo<Mine>(() => {
    const map: Mine = new Map();
    for (const n of neurons) {
      const slug = n.m.slug;
      const next = activity.filter(a => !a.cancelled && a.mentor === slug).sort((a, b) => (a.date || "9").localeCompare(b.date || "9"))[0];
      const isLiked = liked.includes("mentor:" + slug);
      if (isLiked || next) map.set(slug, { liked: isLiked, status: next?.status, date: next?.date, title: next?.title });
    }
    return map;
  }, [neurons, liked, activity]);
  const [lit] = useState(() => easer(.4));
  const [chosen, setChosen] = useState<Need[]>([]);
  const [picked, setPicked] = useState<string>();
  useLoginView("Synapse",{picked,chosen},saved=>{
    setChosen(saved.chosen);
    setPicked(saved.picked);
  });
  const live = useRef({ chosen, picked, mine });
  useLayoutEffect(() => { live.current = { chosen, picked, mine }; });

  const score = (n: Neuron) => chosen.reduce((sum, id) => sum + n.fit[id], 0);
  const ranked = chosen.length
    ? neurons.filter(n => score(n) > 0).sort((a, b) => score(b) - score(a) || a.m.name.localeCompare(b.m.name, "ko"))
    : [...neurons].sort((a, b) => a.m.name.localeCompare(b.m.name, "ko"));
  const current = neurons.find(n => n.m.slug === picked);
  const top = chosen.length ? Math.max(1, ...neurons.map(score)) : 1;

  // Pairs of mentors who worked the same public event.
  const bonds = useMemo(() => {
    const out: [Neuron, Neuron, string][] = [];
    neurons.forEach((a, i) => neurons.slice(i + 1).forEach(b => {
      const shared = a.m.events.find(e => b.m.events.some(f => f.slug === e.slug));
      if (shared) out.push([a, b, shared.name]);
    }));
    return out;
  }, [neurons]);

  function where(n: Neuron): V3 {
    const pull = 1 - .2 * Math.max(0, lit.get(n.m.slug) - .45);
    return { x: n.home.x * pull, y: n.home.y * pull, z: n.home.z * pull };
  }

  function pick(slug?: string) {
    setPicked(slug);
    const n = neurons.find(x => x.m.slug === slug);
    space.current?.focus(n ? where(n) : null, 1.75);
  }

  function draw(f: Frame) {
    const { chosen: need, picked: sel, mine: mineNow } = live.current;
    const max = need.length ? Math.max(1, ...neurons.map(n => need.reduce((s, id) => s + n.fit[id], 0))) : 1;
    const centre = f.project({ x: 0, y: 0, z: 0 });
    const k = f.reduced ? 1 : 1 - Math.exp(-f.dt / .35);
    for (const n of neurons) {
      const s = need.reduce((sum, id) => sum + n.fit[id], 0);
      const goal = sel === n.m.slug ? 1.15 : need.length ? (s ? .55 + .5 * s / max : .1) : sel ? .22 : .42;
      lit.to(n.m.slug, goal, k);
    }
    const pos = new Map(neurons.map(n => [n.m.slug, f.project(where(n))]));

    // Shared-event fibres (faint), brighter around the chosen mentor.
    for (const [a, b] of bonds) {
      const on = sel && (a.m.slug === sel || b.m.slug === sel) ? 1 : 0;
      f.fibre(pos.get(a.m.slug)!, pos.get(b.m.slug)!, "#9fd8ff", (.05 + .06 * Math.min(lit.get(a.m.slug), lit.get(b.m.slug))) + on * .3, .7 + on * .6, .18);
    }

    // Signals from the founder to every mentor who fits the chosen needs.
    for (const n of neurons) {
      const p = pos.get(n.m.slug)!;
      const strength = need.length ? Math.max(0, lit.get(n.m.slug) - .15) : sel === n.m.slug ? .8 : .05;
      // a small bundle of fibres rather than one line
      for (let b = -1; b <= 1; b++) f.fibre(centre, p, n.tone, (.07 + strength * .32) * (b ? .6 : 1), (.6 + strength * .8) * f.grain, .12 + b * .035);
      if (strength > .3 && !f.reduced) {
        for (let i = 0; i < 2; i++) {
          const phase = (f.t * .42 + i * .5 + n.home.x) % 1;
          const q = f.along(centre, p, phase, .12);
          f.glow(n.tone, q.x, q.y, (6 + 8 * strength * p.scale) * f.grain, strength * (1 - Math.abs(phase - .5)));
        }
      }
    }

    // Neurons: dendrite fibres, dust along them and a glowing soma.
    const ctx = f.ctx;
    f.haze("#1fae9f", centre.x, centre.y, 1.1 * f.unit, .1);
    for (const n of neurons) {
      const base = where(n);
      const glow = lit.get(n.m.slug);
      const alpha = Math.min(1, glow);
      const at = pos.get(n.m.slug)!;
      f.haze(n.tone, at.x, at.y, .34 * f.unit * at.scale, .07 + .2 * alpha);
      ctx.strokeStyle = n.tone;
      ctx.fillStyle = n.tone;
      // one path for all fibres of a mentor, then the grains along them
      const grains: number[] = [];
      ctx.globalAlpha = .16 + .4 * alpha;
      ctx.lineWidth = .75 * f.grain;
      ctx.beginPath();
      for (const line of n.strands) {
        line.forEach((pt, i) => {
          const q = f.project({ x: base.x + pt.x, y: base.y + pt.y, z: base.z + pt.z });
          if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y);
          if (i % 3 === 2) grains.push(q.x, q.y);
        });
      }
      ctx.stroke();
      ctx.globalAlpha = .35 + .6 * alpha;
      for (let i = 0; i < grains.length; i += 2) ctx.fillRect(grains[i], grains[i + 1], 1.4 * f.grain, 1.4 * f.grain);
      ctx.globalAlpha = .4 + .6 * alpha;
      n.soma.forEach((g, i) => {
        if (f.light && i % 2) return;
        const q = f.project({ x: base.x + g.x, y: base.y + g.y, z: base.z + g.z }), size = g.s * f.grain;
        ctx.fillRect(q.x, q.y, size, size);
      });
      const p = at;
      const pulse = f.reduced ? 1 : 1 + .08 * Math.sin(f.t * 2.2 + n.home.z * 6);
      f.glow(n.tone, p.x, p.y, (15 + 22 * glow) * f.grain * p.scale * pulse, .45 + .55 * alpha);
      // 내 멘토: 둘레에 하트 색 점선 고리
      if (mineNow.has(n.m.slug)) {
        ctx.globalAlpha = .85;
        ctx.strokeStyle = MINE;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.arc(p.x, p.y, 22 * p.scale, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (sel === n.m.slug && !f.reduced) {
        ctx.globalAlpha = .55 * (1 - (f.t % 1.6) / 1.6);
        ctx.strokeStyle = n.tone;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, (20 + 40 * ((f.t % 1.6) / 1.6)) * p.scale, 0, Math.PI * 2);
        ctx.stroke();
      }
      f.place(n.m.slug, p, sel === n.m.slug ? .6 : need.length && glow > .5 ? .3 : 0);
    }

    // The founder at the centre.
    const beat = f.reduced ? 1 : 1 + .12 * Math.sin(f.t * 3);
    f.glow("#e8fbff", centre.x, centre.y, 28 * f.grain * centre.scale * beat, .95);
    f.glow(need.length ? needOf[need[need.length - 1]].tone : "#8ff3e6", centre.x, centre.y, 64 * f.grain * centre.scale, .45);
    f.place("me", centre, .4);
  }

  const peek = current ? `${current.m.name} 멘토` : chosen.length ? `잘 맞는 멘토 ${ranked.length}명` : "지금 막힌 고민을 골라 보세요";

  const pins = <>
    <div data-pin="me" className={own.me} aria-hidden="true"><span>나의 고민</span></div>
    {neurons.map(n => {
      const s = score(n);
      return <button key={n.m.slug} type="button" data-pin={n.m.slug} className={styles.pin}
        aria-pressed={picked === n.m.slug} data-dim={chosen.length > 0 && !s} data-hot={chosen.length > 0 && s === top}
        aria-label={`${n.m.name} 멘토${s ? " · 잘 맞음" : ""}`}
        onClick={() => pick(picked === n.m.slug ? undefined : n.m.slug)}>
        <span>{n.m.name}<small>{n.m.title.split(/[·,]/)[0]}</small></span>
      </button>;
    })}
  </>;

  const panel = current ? (
    <MentorDetail n={current} chosen={chosen} back={() => pick(undefined)} mine={mine.get(current.m.slug)}
      heart={{ busy: !ready || busy, on: !!mine.get(current.m.slug)?.liked, toggle: () => toggle("mentor:" + current.m.slug) }}
      onLogin={manage || member ? undefined : () => setLogin(current.m.slug)} manage={manage}
      gate={member === null ? () => setLogin("*") : undefined}
      step={d => {
        const list = ranked.includes(current) ? ranked : neurons;
        const i = list.indexOf(current);
        pick(list[(i + d + list.length) % list.length].m.slug);
      }} />
  ) : (
    <>
      {account && <div className={styles.section}>
        <p className={styles.eyebrow} style={{ color: MINE }}>MY SYNAPSE · 내 멘토 {mine.size}</p>
        {mine.size ? <div className={styles.list}>
          {neurons.filter(n => mine.has(n.m.slug)).map(n => {
            const m = mine.get(n.m.slug)!;
            return <button key={n.m.slug} type="button" className={styles.row} onClick={() => pick(n.m.slug)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={n.m.photo} alt="" className={own.face} width={40} height={40} loading="lazy" />
              <span><b>{n.m.name}</b><small>{m.status ? [m.title, m.date && m.date.replaceAll("-", ".")].filter(Boolean).join(" · ") : n.m.title}</small></span>
              <em className={own.mineTag}>{m.status ?? "♥ 관심"}</em>
            </button>;
          })}
        </div> : <p className={styles.lead}>상담을 요청하거나 멘토 카드의 하트를 누르면 내 멘토가 여기에 모여요.</p>}
      </div>}
      <div className={styles.section}>
        <p className={styles.eyebrow}>SYNAPSE · 멘토 연결망</p>
        <h2 className={styles.heading}>지금 가장 막힌 고민은 무엇인가요?</h2>
        <p className={styles.lead}>여러 개를 골라도 돼요. 고민에 맞는 멘토에게 신호가 닿아 밝게 빛납니다.</p>
        <div className={`${styles.chips} ${fx.sky}`} role="group" aria-label="고민 고르기">
          {needs.map(n => {
            const on = chosen.includes(n.id);
            return <button key={n.id} type="button" className={styles.chip} aria-pressed={on} title={n.hint}
              style={on ? { background: n.tone, borderColor: n.tone } : undefined}
              onClick={() => { setChosen(c => on ? c.filter(x => x !== n.id) : [...c, n.id]); space.current?.touch(); }}>
              {n.label}
            </button>;
          })}
          <Constellation />
        </div>
        {chosen.length > 0 && <p className={styles.note}>{chosen.map(id => needOf[id].hint).join(" · ")}</p>}
      </div>
      <div className={styles.section}>
        <p className={styles.eyebrow}>{chosen.length ? `잘 맞는 멘토 ${ranked.length}명` : `온에어플래닛 멘토 ${neurons.length}명`}</p>
        {chosen.length > 0 && !ranked.length && <p className={styles.lead}>고른 고민에 꼭 맞는 멘토가 아직 없어요. 다른 고민을 함께 골라 보세요.</p>}
        <div className={styles.list}>
          {ranked.map(n => {
            const s = score(n);
            return <button key={n.m.slug} type="button" className={styles.row} onClick={() => pick(n.m.slug)}
              onPointerEnter={() => { live.current = { chosen, picked: n.m.slug, mine }; }}
              onPointerLeave={() => { live.current = { chosen, picked, mine }; }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={n.m.photo} alt="" className={own.face} width={40} height={40} loading="lazy" />
              <span><b>{n.m.name}</b><small>{n.m.title}</small></span>
              {chosen.length ? <em aria-label={`맞는 정도 ${Math.ceil(s / top * 3)}/3`}>{"●".repeat(Math.ceil(s / top * 3))}<span className={own.off}>{"●".repeat(3 - Math.ceil(s / top * 3))}</span></em> : <em aria-hidden="true"><Orb small /></em>}
            </button>;
          })}
        </div>
        <p className={styles.note}>선으로 이어진 멘토들은 같은 온에어플래닛 행사에서 함께 활동했어요.</p>
      </div>
    </>
  );


  return <>
    <WorldFrame id="mentor" onSpace={s => { space.current = s; }} draw={draw} pins={pins} pinsKey={neurons.map(n => n.m.slug).join()}
      panel={syncError ? <>{panel}<button type="button" className={styles.ghost} onClick={refresh}>{syncError} 다시 시도</button></> : panel} peek={peek} focus={picked} onBackground={() => picked && pick(undefined)} fit={1.08} pitch={.28}
      intro="가운데 빛이 당신의 고민이에요. 고민을 고르면 잘 맞는 멘토에게 신호가 이어집니다." />
    {loginRequired && <CollectionLogin onClose={() => setLoginRequired(false)} />}
    {login !== undefined && (
      <LoginDialog onClose={() => setLogin(undefined)}
        name={login === "*" ? undefined : login ? logins.find(x => x.slug === login)?.name : undefined} member={login === "*"}>
        {login === "*" ? <>
          <LoginForm />
          <button type="button" onClick={() => setLogin(picked ?? "")} className="mt-3 text-xs font-bold text-mute underline underline-offset-4 hover:text-planet-ink">멘토 비밀번호로 로그인</button>
        </> : <>
          <MentorLoginForm key={login} mentors={login ? logins.filter(x => x.slug === login) : logins} selectedMentor={login || undefined} />
          {login && <button type="button" onClick={() => setLogin("")} className="mt-4 w-full text-center text-xs font-bold text-mute underline underline-offset-4 hover:text-planet-ink">다른 멘토로 로그인</button>}
        </>}
      </LoginDialog>
    )}
  </>;
}

/** 3D 위에 뜨는 멘토 로그인 창. 로그인하면 바로 멘토 관리페이지로 넘어간다 */
function LoginDialog({ name, member, onClose, children }: { name?: string; member?: boolean; onClose: () => void; children: React.ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal(); }, []);
  return (
    <dialog ref={dialog} onClose={onClose} aria-label={member ? "로그인" : "멘토 로그인"}
      onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(26rem,calc(100%-1.5rem))] overflow-y-auto rounded-3xl border border-white/20 bg-white p-0 text-ink shadow-[0_30px_80px_-20px_rgba(60,230,210,0.45)] backdrop:bg-[#030817]/70 backdrop:backdrop-blur-sm">
      <header className="flex items-start justify-between gap-3 bg-[radial-gradient(120%_140%_at_0%_0%,#d9fff7,#eef4ff_60%)] px-5 py-4">
        <div className="min-w-0">
          <p className="text-[11px] font-black tracking-[0.22em] text-[#0f8f7e]">{member ? "MEMBER LOGIN" : "MENTOR LOGIN"}</p>
          <h2 className="mt-1 text-lg font-black">{member ? "로그인" : name ? `${name} 멘토 로그인` : "멘토 로그인"}</h2>
          <p className="mt-0.5 text-xs text-ink/70">{member ? "가입한 이메일로 로그인 링크를 받아요. 기업은 로그인하면 멘토에게 상담을 요청할 수 있어요." : "로그인하면 바로 멘토 관리페이지로 이동합니다."}</p>
        </div>
        <button type="button" onClick={() => dialog.current?.close()} className="inline-flex min-h-9 shrink-0 items-center rounded-xl border border-ink/15 bg-white px-3 text-xs font-bold hover:border-planet-ink">닫기</button>
      </header>
      <div className="p-5">{children}</div>
    </dialog>
  );
}

type Heart = { busy: boolean; on: boolean; toggle: () => void };
function MentorDetail({ n, chosen, back, step, onLogin, manage, gate, mine, heart }: { n: Neuron; chosen: Need[]; back: () => void; step: (d: number) => void; onLogin?: () => void; manage: Manage; gate?: () => void;
  mine?: { liked: boolean; status?: string; date?: string; title?: string }; heart?: Heart }) {
  const why = chosen.filter(id => n.fit[id] > 0).map(id => needOf[id].label);
  const inquiry = `/mentoring/mentors/${n.m.slug}/inquiry`;
  return (
    <div className={styles.section}>
      <div className={own.nav}>
        <button type="button" className={styles.back} onClick={back}>← 고민 고르기</button>
        <span>
          <button type="button" aria-label="이전 멘토" onClick={() => step(-1)}>‹</button>
          <button type="button" aria-label="다음 멘토" onClick={() => step(1)}>›</button>
        </span>
      </div>
      <div className={own.card} style={{ "--tone": n.tone } as React.CSSProperties}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={n.m.photo} alt={`${n.m.name} 멘토`} width={84} height={108} />
        <div>
          <p className={styles.eyebrow}>MENTOR</p>
          <h2 className={styles.heading}>{n.m.name}</h2>
          <p className={own.role}>{n.m.title}</p>
        </div>
      </div>
      {mine?.status && <p className={own.mineBadge}>내 상담 · {[mine.title, mine.date && mine.date.replaceAll("-", "."), mine.status].filter(Boolean).join(" · ")}</p>}
      {why.length > 0 && <p className={own.why}><b>추천 이유</b> 고른 고민 중 <strong>{why.join(", ")}</strong>에 맞는 경험이 있어요.</p>}
      <p className={styles.lead}>{n.m.summary}</p>
      <div className={styles.tags}>
        {n.m.tags.map(t => <span key={t} data-hit={chosen.some(id => needOf[id].words.test(t))}>{t}</span>)}
      </div>
      {n.m.events.length > 0 && <div className={styles.section}>
        <p className={styles.eyebrow}>함께한 온에어플래닛 행사</p>
        <div className={styles.list}>
          {n.m.events.map(e => <Link key={e.slug} className={styles.row} href={`/events/${e.slug}`}>
            <span aria-hidden="true" className={own.dot} />
            <span><b>{e.name}</b></span><em aria-hidden="true"><Orb small /></em>
          </Link>)}
        </div>
      </div>}
      {/* 상담 요청은 기업 회원 서비스: 로그인 전에는 로그인 창을 연다 */}
      {gate
        ? <button type="button" className={styles.cta} onClick={gate}>로그인하고 상담 요청하기<Orb /></button>
        : <Link className={styles.cta} href={inquiry} onClick={() => {
          if (!why.length || drafts.has(inquiry)) return;
          drafts.set(inquiry, new Map([["message", [`3D 멘토 연결망에서 고른 고민: ${why.join(", ")}\n\n`]]]));
        }}>상담 요청하기<Orb /></Link>}
      {heart && <button type="button" className={styles.ghost} data-fx="star" disabled={heart.busy} aria-pressed={heart.on} onClick={heart.toggle}>
        {heart.on ? "관심 멘토에서 빼기" : "관심 멘토로 담기"}<span data-heart="" aria-hidden="true">{heart.on ? "♥" : "♡"}</span>
      </button>}
      <Link className={styles.ghost} href={`/mentoring/mentors/${n.m.slug}`}>멘토 소개 자세히 보기<Orb small /></Link>
      <p className={styles.note}>{gate
        ? "상담 요청은 기업 회원 서비스예요. 로그인 창에서 회원가입도 할 수 있어요."
        : "상담 요청서에는 고른 고민이 미리 적혀 있어요. 보내기 전에 자유롭게 고칠 수 있어요."}</p>
      {/* 멘토 본인: 이 카드에서 바로 로그인해 관리페이지로 */}
      {onLogin && <button type="button" className={own.login} onClick={onLogin}><span aria-hidden="true">🔒</span> {n.m.name} 멘토이신가요? 로그인</button>}
      {manage && <Link className={own.login} href={manage.href}><span aria-hidden="true">🔑</span> 멘토 관리페이지로 가기</Link>}
    </div>
  );
}
