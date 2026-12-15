"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { chapters } from "../content";
import { BrandLogo } from "@/components/ui/LogoMark";
import { ids, worlds, type World } from "@/app/support/worlds";
import { makePlanet } from "./planet";
import ServiceMenu from "@/app/support/ServiceMenu";
import { universeHref } from "@/app/support/journey";
import styles from "./orbit.module.css";

const content: Record<World, { question: string; detail: string; action: string; position: [number, number]; icon: string }> = {
  support: {
    question: "우리 팀이 신청할 수 있는 지원사업은?",
    detail: "지역과 창업 단계, 필요한 자금에 맞춰 공고를 찾아보세요.",
    action: "지원사업 찾기", position: [26, 18],
    icon: "M12 6a4 4 0 0 0-8 1 4 4 0 0 0-1 7 4 4 0 0 0 2 4 4 4 0 0 0 7 0V6a4 4 0 0 1 8 1 4 4 0 0 1 1 7 4 4 0 0 1-2 4 4 4 0 0 1-7 0M4 7q5 1 4 5M3 14q5-1 5 3M20 7q-5 1-4 5M21 14q-5-1-5 3",
  },
  mentor: {
    question: "투자자에게 무엇부터 보여줘야 할까요?",
    detail: "멘토와 함께 IR 자료를 검토하고 발표를 준비하세요.",
    action: "멘토 만나기", position: [76, 17],
    icon: "M3 20v-2a5 5 0 0 1 5-5h1a5 5 0 0 1 5 5v2M12 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M16 4a3.5 3.5 0 0 1 0 7M16 13q5 0 5 5v2",
  },
  pmf: {
    question: "고객은 왜 우리 제품을 선택할까요?",
    detail: "고객이 원하는 결과와 제품의 쓰임을 매거진에서 살펴보세요.",
    action: "PMF 매거진 읽기", position: [87, 62],
    icon: "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14",
  },
  event: {
    question: "사업계획서를 어디서 배울 수 있을까요?",
    detail: "창업 현장에서 진행한 강의와 멘토링 행사 기록을 만나보세요.",
    action: "행사·교육 보기", position: [56, 86],
    icon: "M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M3 10h18M8 3v4m8-4v4M8 15h2m4 0h2",
  },
  project: {
    question: "첫 제품에 어떤 기능을 담아야 할까요?",
    detail: "고객 검증부터 MVP 제작까지 함께할 범위를 상의하세요.",
    action: "프로젝트 문의하기", position: [17, 76],
    icon: "M12 2 2.8 7v10L12 22l9.2-5V7L12 2ZM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5v5",
  },
};

function Arrow() {
  return <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" aria-hidden="true"><path d="M3 12h17m-7-7 7 7-7 7"/></svg>;
}

const sections = chapters.filter(section => section.nav);

export function OrbitHeader({ preview = false, rehearsal = false, flight = false }: {
  preview?: boolean;
  rehearsal?: boolean;
  flight?: boolean;
}) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    if (preview || rehearsal) return;
    // During the flight change the header size while it is out of view.
    const onScroll = () => setScrolled(window.scrollY > (flight ? window.innerHeight * 1.5 : 24));
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [preview, rehearsal, flight]);

  return <header className={styles.header} data-fixed={!preview} data-scrolled={scrolled}>
    <a href={preview || rehearsal ? "/" : "#m-intro"} aria-label="온에어플래닛 처음으로"><BrandLogo className={styles.logo} /></a>
    <nav className={styles.nav} aria-label="온에어플래닛 소개">
      {sections.map(section => <a key={section.id}
        href={(preview || rehearsal ? "/#" : "#") + section.id}>{section.label}</a>)}
      <Link className={styles.contact} href="/mentoring/inquiry">프로젝트 문의 <Arrow /></Link>
    </nav>
    {!preview && <ServiceMenu dark sections={sections} />}
  </header>;
}

export default function OrbitHero({ preview = false, rehearsal = false, planetRenderer = makePlanet }: {
  preview?: boolean;
  rehearsal?: boolean;
  planetRenderer?: typeof makePlanet;
}) {
  const [selected, setSelected] = useState<World>("support");
  const [bar, setBar] = useState(false);
  const [paused, setPaused] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof makePlanet> | null>(null);
  const index = ids.indexOf(selected);
  const copy = content[selected];

  useEffect(() => {
    if (preview || rehearsal) return;
    try {
      const previous = sessionStorage.getItem("onairplanet.home.service");
      const service = ids.find(id => id === previous);
      if (service) setSelected(service);
    } catch { /* Private browsing may block storage. */ }
  }, [preview, rehearsal]);
  function select(id: World) {
    setSelected(id);
    if (!preview && !rehearsal) {
      try { sessionStorage.setItem("onairplanet.home.service", id); } catch { /* Optional. */ }
    }
  }

  useEffect(() => {
    const globe = planetRenderer(canvas.current!);
    scene.current = globe;
    return () => globe.dispose();
  }, [planetRenderer]);
  useEffect(() => { scene.current?.select(selected, bar, paused); }, [selected, bar, paused]);

  return <>
    <link rel="preload" as="image" href="/orbit/planet.webp" />
    {planetRenderer === makePlanet && <OrbitHeader preview={preview} />}
    <section id={planetRenderer === makePlanet ? "m-intro" : "orbit-hero"} className={styles.page} data-layout={bar ? "bar" : "orbit"} data-preview={preview}
      style={{ "--focus": worlds[selected].tone } as CSSProperties}>
    <div className={styles.hero}>
      <div className={styles.intro}>
        <p className={styles.eyebrow}>극초기 스타트업 멘토링</p>
        <h1>스타트업의 시작을<br/><span>돕는 파트너</span></h1>
      </div>
      <div className={styles.space}>
        <canvas ref={canvas} aria-hidden="true" />
        <div role="group" aria-label="서비스 선택" className={styles.nodes}>
          {ids.map(id => {
            const { position, icon } = content[id];
            return <button key={id} type="button" data-world={id} aria-pressed={selected === id}
              aria-controls="home-service" onClick={() => select(id)}
              style={{ "--x": position[0] + "%", "--y": position[1] + "%", "--tone": worlds[id].tone } as CSSProperties}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" aria-hidden="true">
                <path d={icon} />
              </svg>{worlds[id].name}
            </button>;
          })}
        </div>
      </div>
      <div className={styles.discover} id="home-service" aria-live="polite">
        <div className={styles.chapter}>
          <span>0{index+1}</span><i /> {worlds[selected].label}
        </div>
        <div key={selected} className={styles.description}>
          <h2>{copy.question}</h2>
          <p>{copy.detail}</p>
        </div>
        <Link href={worlds[selected].href} className={styles.action}>{copy.action}<Arrow /></Link>
      </div>
    </div>
    <div className={styles.bottom}>
      <div className={styles.pager}>
        <button aria-label="이전 서비스" onClick={() => select(ids[(index + ids.length - 1) % ids.length])}><Arrow /></button>
        <button aria-label="다음 서비스" onClick={() => select(ids[(index + 1) % ids.length])}><Arrow /></button>
        <span>0{index+1} <i>/</i> 05</span>
      </div>
      {preview ? <div className={styles.switcher} aria-label="서비스 메뉴 배치" role="group">
        <button aria-pressed={!bar} onClick={() => setBar(false)}><svg viewBox="0 0 20 20"><ellipse cx="10" cy="10" rx="9" ry="4" transform="rotate(-35 10 10)"/><circle cx="10" cy="10" r="2"/></svg>궤도형</button>
        <button aria-pressed={bar} onClick={() => setBar(true)}><svg viewBox="0 0 20 20"><path d="M2 7h4v6H2zM8 7h4v6H8zM14 7h4v6h-4z"/></svg>가로형</button>
      </div> : <Link className={styles.universe} href={universeHref}>우주로 들어가기 <Arrow /></Link>}
      <button className={styles.play} aria-label={paused ? "모션 재생" : "모션 일시 정지"} aria-pressed={paused} onClick={() => setPaused(!paused)}>
        <svg viewBox="0 0 20 20" width="18" height="18" fill="currentColor" aria-hidden="true"><path d={paused ? "M6 3L17 10 6 17z" : "M5 4h3v12H5zM12 4h3v12h-3z"} /></svg>
      </button>
    </div>
  </section>
  </>;
}
