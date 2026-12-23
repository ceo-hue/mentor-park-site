"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { Orb } from "@/components/ui/Orb";
import { LoginLink, useLoginView } from "@/components/member/LoginLink";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BrandLogo } from "@/components/ui/LogoMark";
import { services as ids, worlds, type Service, type World } from "@/app/support/worlds";
import { MyButton, MyMenu } from "@/components/member/MyMenu";
import { Icon } from "@/app/onair/Icon";
import { useMember, type PersonalTab } from "@/components/member/useMember";
import { WorkspaceDialog } from "@/app/universe/WorkspaceDialog";
import { makePlanet } from "./planet";
import styles from "./orbit.module.css";

type HomeService = Service;
// Each service is a 3D sculpture; its name faces away from the planet.
const content: Record<HomeService, { question: string; detail: string; action: string; position: [number, number]; icon: string }> = {
  support: {
    question: "우리 팀이 받을 수 있는 지원사업과 투자는?",
    detail: "조건에 맞는 정부지원사업과, 투자 단계에 맞는 투자사를 찾아보세요.",
    action: "지원사업 찾기", position: [61, 15],
    icon: "M12 6a4 4 0 0 0-8 1 4 4 0 0 0-1 7 4 4 0 0 0 2 4 4 4 0 0 0 7 0V6a4 4 0 0 1 8 1 4 4 0 0 1 1 7 4 4 0 0 1-2 4 4 4 0 0 1-7 0M4 7q5 1 4 5M3 14q5-1 5 3M20 7q-5 1-4 5M21 14q-5-1-5 3",
  },
  mentor: {
    question: "지금 막힌 고민, 누구와 상의할까요?",
    detail: "사업계획서부터 투자 발표까지 멘토단과 함께 풀어 보세요.",
    action: "멘토링 과정 보기", position: [86, 61],
    icon: "M3 20v-2a5 5 0 0 1 5-5h1a5 5 0 0 1 5 5v2M12 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M16 4a3.5 3.5 0 0 1 0 7M16 13q5 0 5 5v2",
  },
  event: {
    question: "사업계획서와 피칭은 어디서 배울까요?",
    detail: "창업 행사에 참여하고, 강의와 실무 가이드로 직접 준비해 보세요.",
    action: "프로그램 보기", position: [39, 85],
    icon: "M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M3 10h18M8 3v4m8-4v4M8 15h2m4 0h2",
  },
  pmf: {
    question: "고객은 왜 우리 제품을 선택할까요?",
    detail: "세 질문 자가 진단과 매거진으로 고객과 제품이 맞물리는지 확인하세요.",
    action: "PMF 여정 보기", position: [14, 39],
    icon: "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14",
  },
};

function Arrow() {
  return <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" aria-hidden="true"><path d="M3 12h17m-7-7 7 7-7 7"/></svg>;
}

/** mentor and PMF fly into the home journey; support and events fly to their pages */
// 히어로의 네 행성은 아래 여정의 각 서비스 장면으로 데려간다 (3D 공간은 그 장면에서 들어간다)
const journeyLinks: Partial<Record<HomeService,string>> = {
  support: "m-support", mentor: "m-mentor", event: "m-event", pmf: "m-pmf",
};

export function OrbitHeader({ preview = false, rehearsal = false, flight = false }: {
  preview?: boolean;
  rehearsal?: boolean;
  flight?: boolean;
}) {
  const member = useMember();
  const myDialog = useRef<HTMLDialogElement>(null);
  const [panel, setPanel] = useState<PersonalTab | null>(null);
  const [scrolled, setScrolled] = useState(false);
  useLoginView("home",scrolled,setScrolled);
  useEffect(() => {
    if (preview || rehearsal) return;
    // During the flight change the header size while it is out of view.
    const onScroll = () => setScrolled(window.scrollY > (flight ? window.innerHeight * 1.5 : 24));
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [preview, rehearsal, flight]);

  return <>
    <header className={styles.header} data-fixed={!preview} data-scrolled={scrolled}>
      <a href={preview || rehearsal ? "/" : "#m-intro"} aria-label="온에어플래닛 처음으로"><BrandLogo className={styles.logo} /></a>
      <nav className={styles.nav} aria-label="주 메뉴">
        <Link href="/onair" className={styles.onair}><i aria-hidden="true" />ON AIR</Link>
        {member ? <MyButton className={styles.contact} dialog={myDialog} />
          : <LoginLink className={styles.contact} aria-label="MY · 로그인"><Icon name="user" />MY</LoginLink>}
      </nav>
    </header>
    {member && <MyMenu member={member} dialog={myDialog} onPersonal={setPanel} />}
    {member && panel && <WorkspaceDialog initial={panel} onClose={() => setPanel(null)} />}
  </>;
}

type Controller = ReturnType<typeof makePlanet> & {
  hover?(id: World | null): void;
  enter?(id: World, anchor: string | undefined, navigate: () => void): void;
};

const noSubscribe = () => () => {};
const initialService = (): HomeService => "support";
function rememberedService(): HomeService {
  try {
    const previous = sessionStorage.getItem("onairplanet.home.service");
    return ids.find(id => id === previous) ?? initialService();
  } catch {
    return initialService();
  }
}

export default function OrbitHero({ preview = false, rehearsal = false, planetRenderer = makePlanet }: {
  preview?: boolean;
  rehearsal?: boolean;
  planetRenderer?: (canvas: HTMLCanvasElement) => Controller;
}) {
  const restored = useSyncExternalStore(noSubscribe, preview || rehearsal ? initialService : rememberedService, initialService);
  const [choice, setSelected] = useState<HomeService>();
  const selected = choice ?? restored;
  const [bar, setBar] = useState(false);
  const [paused, setPaused] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<Controller | null>(null);
  const router = useRouter();
  const sculpted = planetRenderer !== makePlanet;
  const direct = sculpted && !rehearsal && !preview;
  function highlight(id: HomeService) {
    if (!sculpted) return;
    setSelected(id);
    scene.current?.hover?.(id);
    if (direct && !journeyLinks[id]) router.prefetch(worlds[id].href);
  }
  function enter(id: HomeService) {
    select(id);
    if (!direct) return;
    const anchor = journeyLinks[id];
    const navigate = () => router.push(anchor ? "/#" + anchor : worlds[id].href);
    if (scene.current?.enter) scene.current.enter(id, anchor, navigate);
    else navigate();
  }
  function follow(e: React.MouseEvent<HTMLAnchorElement>) {
    if (!direct || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
    e.preventDefault();
    e.stopPropagation();
    enter(selected);
  }
  const index = ids.indexOf(selected);
  const copy = content[selected];

  function select(id: HomeService) {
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
    <link rel="preload" as="image" href={sculpted ? "/orbit/saturn.webp" : "/orbit/planet.webp"} />
    {planetRenderer === makePlanet && <OrbitHeader preview={preview} />}
    <section id={planetRenderer === makePlanet ? "m-intro" : "orbit-hero"} className={styles.page} data-layout={bar ? "bar" : "orbit"} data-preview={preview}
      style={{ "--focus": worlds[selected].tone } as CSSProperties}>
    <div className={styles.hero}>
      <div className={styles.intro}>
        <p className={styles.eyebrow}>극초기 스타트업 멘토링</p>
        <h1>스타트업의 시작을<br/><span>돕는 파트너</span></h1>
      </div>
      <div className={styles.space} data-home-planet="">
        <canvas ref={canvas} aria-hidden="true" />
        <div role="group" aria-label="서비스 선택" className={styles.nodes} data-sculptures={sculpted}>
          {ids.map(id => {
            const { position, icon } = content[id];
            return <button key={id} type="button" data-world={id} aria-pressed={direct ? undefined : selected === id}
              data-selected={selected === id} aria-controls="home-service"
              onPointerEnter={e => { if (e.pointerType !== "touch") highlight(id); }}
              onPointerLeave={() => scene.current?.hover?.(null)}
              onFocus={e => { if (e.currentTarget.matches(":focus-visible")) highlight(id); }}
              onBlur={() => scene.current?.hover?.(null)}
              onClick={() => enter(id)}
              style={{ "--x": position[0] + "%", "--y": position[1] + "%", "--tone": worlds[id].tone } as CSSProperties}>
              {sculpted ? <span data-model="" aria-hidden="true" /> : <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" aria-hidden="true">
                <path d={icon} />
              </svg>}
              <span data-label="">{worlds[id].name}</span>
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
        {journeyLinks[selected]
          ? <a href={(preview || rehearsal ? "/#" : "#")+journeyLinks[selected]} className={styles.action} onClick={follow}>{copy.action}<Orb /></a>
          : <Link href={worlds[selected].href} className={styles.action} onClick={follow}>{copy.action}<Orb /></Link>}
      </div>
    </div>
    {sculpted && <span data-orbit-sky="" aria-hidden="true" />}
    <div className={styles.bottom}>
      <div className={styles.pager}>
        <button aria-label="이전 서비스" onClick={() => select(ids[(index + ids.length - 1) % ids.length])}><Arrow /></button>
        <button aria-label="다음 서비스" onClick={() => select(ids[(index + 1) % ids.length])}><Arrow /></button>
        <span>0{index+1} <i>/</i> 0{ids.length}</span>
      </div>
      {preview ? <div className={styles.switcher} aria-label="서비스 메뉴 배치" role="group">
        <button aria-pressed={!bar} onClick={() => setBar(false)}><svg viewBox="0 0 20 20"><ellipse cx="10" cy="10" rx="9" ry="4" transform="rotate(-35 10 10)"/><circle cx="10" cy="10" r="2"/></svg>궤도형</button>
        <button aria-pressed={bar} onClick={() => setBar(true)}><svg viewBox="0 0 20 20"><path d="M2 7h4v6H2zM8 7h4v6H8zM14 7h4v6h-4z"/></svg>가로형</button>
      </div> : <Link className={styles.universe} href="/onair"><i className={styles.live} aria-hidden="true" />지금 ON AIR 보기 <Arrow /></Link>}
      <button className={styles.play} aria-label={paused ? "모션 재생" : "모션 일시 정지"} aria-pressed={paused} onClick={() => setPaused(!paused)}>
        <svg viewBox="0 0 20 20" width="18" height="18" fill="currentColor" aria-hidden="true"><path d={paused ? "M6 3L17 10 6 17z" : "M5 4h3v12H5zM12 4h3v12h-3z"} /></svg>
      </button>
    </div>
  </section>
  </>;
}
