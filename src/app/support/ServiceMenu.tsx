"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { drafts, lastNotice, resumeSupport, universeHref } from "./journey";
import { services, spaceOf, worlds, type World } from "./worlds";
import { pages } from "./hierarchy";
import { AccountLinks } from "@/components/member/AccountLinks";
import styles from "./serviceMenu.module.css";

/** what you do in each 3D space (the flat page stays one tap away) */
const hints: Record<World, string> = {
  support: "조건을 말하면 맞는 공고가 빛나요",
  mentor: "고민을 고르면 맞는 멘토가 밝아져요",
  pmf: "세 질문으로 고객과 제품의 공명 진단",
  event: "다가오는 행사와 지난 강의 보기",
  investor: "투자 단계와 분야로 투자사 찾기",
  project: "필요한 일을 골라 프로젝트 설계하기",
};

function Symbol({ id }: { id: World }) {
  return <svg viewBox="0 0 32 32" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="1.55" aria-hidden="true">
    {id === "support" && <path d="M16 8a5 5 0 0 0-10 1 5 5 0 0 0-2 8 5 5 0 0 0 3 7 5 5 0 0 0 9-1V8a5 5 0 0 1 10 1 5 5 0 0 1 2 8 5 5 0 0 1-3 7 5 5 0 0 1-9-1M6 9q6 1 5 6M4 17q6-1 7 4M26 9q-6 1-5 6M28 17q-6-1-7 4" />}
    {id === "mentor" && <><path d="m3 15 5 4-4 7m9 3-5-10 16-7-5-9m5 9 4-7m-4 7 6 4"/><circle cx="9" cy="19" r="3.5"/><circle cx="23" cy="12" r="3.5"/></>}
    {id === "pmf" && <><circle cx="11" cy="16" r="9"/><circle cx="21" cy="16" r="9"/></>}
    {id === "event" && <g transform="rotate(-30 16 16)"><ellipse cx="16" cy="16" rx="15" ry="6"/><ellipse cx="16" cy="16" rx="10" ry="10"/><circle cx="16" cy="16" r="2" fill="currentColor"/></g>}
    {id === "investor" && <path d="M9 3c0 7 14 9 14 13s-14 6-14 13M23 3c0 7-14 9-14 13s14 6 14 13M11 7h10M10 12h12M10 20h12M11 25h10"/>}
    {id === "project" && <path d="m16 2 12 7v14l-12 7-12-7V9L16 2Zm0 28V16L4 9m12 7 12-7M10 5.5l12 7v14M22 5.5l-12 7v14"/>}
  </svg>;
}

export default function ServiceMenu({ dark = false, sections }: {
  dark?: boolean;
  /** in-page chapters of the home, listed under the services on phones */
  sections?: { id: string; label: string }[];
}) {
  const path = usePathname();
  const inSpace = services.find(id => path === spaceOf(id));
  const dialog = useRef<HTMLDialogElement>(null);
  const [notice, setNotice] = useState("");
  const [unfinished, setUnfinished] = useState<string[]>([]);
  const [opened, setOpened] = useState(false);
  useEffect(() => { dialog.current?.close(); }, [path]);
  function open(trigger: HTMLButtonElement) {
    const el = dialog.current!;
    const rect = trigger.getBoundingClientRect();
    setNotice(lastNotice());
    setUnfinished([...drafts.keys()]);
    el.style.setProperty("--top", Math.max(12, rect.bottom + 10) + "px");
    el.style.setProperty("--right", Math.max(14, Math.min(innerWidth - 384, innerWidth - rect.right)) + "px");
    el.showModal();
    setOpened(true);
  }
  const close = () => dialog.current?.close();
  return <>
    <button className={styles.trigger} data-dark={dark} data-open={opened} aria-label="전체 서비스" aria-haspopup="dialog" type="button"
      aria-expanded={opened} onClick={e => open(e.currentTarget)}>
      {/* the four services as four planet dots: a diamond on hover, an × while the menu is open */}
      <span className={styles.dots} aria-hidden="true">
        {services.map(id => <i key={id} style={{ "--tone": worlds[id].tone } as CSSProperties} />)}
      </span>
      <span>전체 서비스</span>
    </button>
    <dialog className={styles.menu} ref={dialog} aria-label="전체 서비스" data-lenis-prevent="" onClose={() => setOpened(false)}
      onClick={e => { if (e.target === dialog.current) close(); }}>
      <div>
        <div className={styles.top}><strong>ONAIR PLANET <span>UNIVERSE</span></strong>
          <button aria-label="메뉴 닫기" type="button" onClick={close}>×</button></div>
        <Link className={styles.onair} href="/onair" onClick={close} aria-current={path === "/onair" ? "location" : undefined}>
          <i aria-hidden="true" />
          <span><b>ON AIR 광장</b><small>지금 열린 행사와 멘토단, 다가올 일정</small></span>
          <em aria-hidden="true">{path === "/onair" ? "현재 위치" : "→"}</em>
        </Link>
        <Link className={styles.enter} href={universeHref} onClick={close}>
          {/* the same four planet dots as the menu button, orbiting the universe */}
          <i aria-hidden="true"><s />
            {services.map((id, n) => <u key={id} style={{ "--tone": worlds[id].tone, "--n": n } as CSSProperties} />)}
          </i>
          <span><b>우주로 들어가기</b><small>네 가지 서비스를 3D로 둘러보세요</small></span>
          <em aria-hidden="true">✦</em>
        </Link>
        <p className={styles.label}>서비스 <span>누르면 3D로</span></p>
        <nav aria-label="서비스">
          {services.map(id => {
            const world = worlds[id];
            const here = inSpace === id;
            const current = pages[id].filter(page => path === page.href || path.startsWith(page.href + "/"))
              .sort((a, b) => b.href.length - a.href.length)[0];
            return <div key={id} className={styles.row} style={{ "--color": world.tone } as CSSProperties} data-here={here || !!current}>
              <Link href={id === "support" ? resumeSupport : id === "event" ? world.href : spaceOf(id)} onClick={close} aria-current={here ? "location" : undefined}>
                <Symbol id={id} />
                <span><b>{world.name}</b><small>{id === "support" && notice ? notice : hints[id]}</small></span>
                <em>{here ? "현재 위치" : <span aria-hidden="true">→</span>}</em>
              </Link>
              <ul className={styles.pages} aria-label={`${world.name} 화면`}>
                {pages[id].map(page => <li key={page.href}>
                  <Link href={page.href} onClick={close} aria-current={current === page ? "location" : undefined}>{page.label}</Link>
                </li>)}
              </ul>
            </div>;
          })}
        </nav>
        <div className={styles.account} onClick={close}>
          <AccountLinks pillClass={styles.consult} after={<> <span aria-hidden="true">→</span></>} />
        </div>
        {sections && <div className="mt-3 flex items-center justify-around border-t border-white/15 pt-2 min-[851px]:hidden">
          {sections.map(section => <a key={section.id} href={"#" + section.id} onClick={close}
            className="px-1 py-3 text-sm font-semibold text-[#c7daef]">{section.label}</a>)}
        </div>}
        {unfinished.filter(url => path !== url).map(url => <Link key={url} className={styles.continue} onClick={close} href={url}>
          {url === worlds.project.href ? "프로젝트 의뢰" : "상담 신청"} 이어 쓰기 →
        </Link>)}
      </div>
    </dialog>
  </>;
}
