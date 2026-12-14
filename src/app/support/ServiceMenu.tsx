"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { drafts, lastNotice, resumeSupport, universeHref } from "./journey";
import { ids, worlds, type World } from "./worlds";
import styles from "./serviceMenu.module.css";

const hints: Record<World, string> = {
  support: "조건에 맞는 공고 찾기",
  mentor: "멘토 소개와 상담 요청",
  pmf: "고객이 제품을 선택하는 이유",
  event: "창업 행사와 강의 기록",
  project: "PMF 검증 · MVP 제작 · IR 문의",
};

function Symbol({ id }: { id: World }) {
  return <svg viewBox="0 0 32 32" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="1.55" aria-hidden="true">
    {id === "support" && <path d="M16 8a5 5 0 0 0-10 1 5 5 0 0 0-2 8 5 5 0 0 0 3 7 5 5 0 0 0 9-1V8a5 5 0 0 1 10 1 5 5 0 0 1 2 8 5 5 0 0 1-3 7 5 5 0 0 1-9-1M6 9q6 1 5 6M4 17q6-1 7 4M26 9q-6 1-5 6M28 17q-6-1-7 4" />}
    {id === "mentor" && <><path d="m3 15 5 4-4 7m9 3-5-10 16-7-5-9m5 9 4-7m-4 7 6 4"/><circle cx="9" cy="19" r="3.5"/><circle cx="23" cy="12" r="3.5"/></>}
    {id === "pmf" && <><circle cx="11" cy="16" r="9"/><circle cx="21" cy="16" r="9"/></>}
    {id === "event" && <g transform="rotate(-30 16 16)"><ellipse cx="16" cy="16" rx="15" ry="6"/><ellipse cx="16" cy="16" rx="10" ry="10"/><circle cx="16" cy="16" r="2" fill="currentColor"/></g>}
    {id === "project" && <path d="m16 2 12 7v14l-12 7-12-7V9L16 2Zm0 28V16L4 9m12 7 12-7M10 5.5l12 7v14M22 5.5l-12 7v14"/>}
  </svg>;
}

export default function ServiceMenu({ dark = false }: { dark?: boolean }) {
  const path = usePathname();
  const current = ids.find(id => path === worlds[id].href || path === "/universe/" + id || (id === "mentor" && path.startsWith(worlds[id].href + "/")));
  const dialog = useRef<HTMLDialogElement>(null);
  const [notice, setNotice] = useState("");
  const [unfinished, setUnfinished] = useState<string[]>([]);
  useEffect(() => { dialog.current?.close(); }, [path]);
  function open(trigger: HTMLButtonElement) {
    const el = dialog.current!;
    const rect = trigger.getBoundingClientRect();
    setNotice(lastNotice());
    setUnfinished([...drafts.keys()]);
    el.style.setProperty("--top", Math.max(12, rect.bottom + 10) + "px");
    el.style.setProperty("--right", Math.max(14, Math.min(innerWidth - 384, innerWidth - rect.right)) + "px");
    el.showModal();
  }
  const close = () => dialog.current?.close();
  return <>
    <button className={styles.trigger} data-dark={dark} aria-label="전체 서비스" aria-haspopup="dialog" type="button"
      onClick={e => open(e.currentTarget)}>
      <Symbol id="event" /><span>전체 서비스</span>
    </button>
    <dialog className={styles.menu} ref={dialog} aria-label="전체 서비스" data-lenis-prevent=""
      onClick={e => { if (e.target === dialog.current) close(); }}>
      <div>
        <div className={styles.top}><strong>ONAIR PLANET <span>UNIVERSE</span></strong>
          <button aria-label="메뉴 닫기" type="button" onClick={close}>×</button></div>
        <nav aria-label="서비스 바로가기">
          {ids.map(id => {
            const world = worlds[id];
            const here = current === id;
            return <Link key={id} href={id === "support" ? resumeSupport : world.href} onClick={close}
              aria-current={here ? "location" : undefined} style={{ "--color": world.tone } as CSSProperties}>
              <Symbol id={id} />
              <span><b>{world.name}</b><small>{id === "support" && notice ? notice : hints[id]}</small></span>
              <em>{here ? "현재 위치" : "→"}</em>
            </Link>;
          })}
        </nav>
        {unfinished.filter(url => path !== url).map(url => <Link key={url} className={styles.continue} onClick={close} href={url}>
          {url === worlds.project.href ? "프로젝트 문의" : "멘토링 요청"} 이어 쓰기 →
        </Link>)}
        <Link className={styles.map} href={universeHref} onClick={close}>3D로 둘러보기 <span>↗</span></Link>
      </div>
    </dialog>
  </>;
}
