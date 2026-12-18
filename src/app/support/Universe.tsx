import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { aim } from "@/app/RouteMotion";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogoMark } from "@/components/ui/LogoMark";
import { loginHref, PLAZA_ROLE, useMember } from "@/components/member/useMember";
import type { createScene } from "./scene";
import { exploreSpace } from "./universeScene";
import { mapIds, parents, services, spaceOf, worlds, type World, type Suggestion } from "./worlds";
import styles from "./universe.module.css";

/** 로그인한 회원의 관심 · 일정 (서버 /mentoring/me/plaza) */
type Mine = { liked: string[]; schedule: string[]; activity: { date: string; time: string; title: string; status: string; event?: string }[] };

const day = (date: string) => { const [, m, d] = date.split("-"); return m && d ? `${Number(m)}.${Number(d)}` : date; };

/** 나의 우주: 조형물마다 붙는 내 정보 한 줄 */
function badges(mine: Mine, today: string): Partial<Record<World, string>> {
  const count = (prefix: string) => mine.liked.filter(id => id.startsWith(prefix)).length;
  const upcoming = mine.activity.filter(a => !a.event && a.date >= today && a.status !== "완료").sort((a, b) => a.date.localeCompare(b.date));
  const events = new Set([...mine.activity.filter(a => a.event && a.status !== "완료").map(a => a.event), ...mine.schedule.filter(id => id.startsWith("event:"))]).size;
  const support = count("support:"), liked = count("event:");
  return {
    support: support ? `관심 공고 ${support}` : "맞춤 공고 찾기",
    mentor: upcoming[0] ? `다음 상담 ${day(upcoming[0].date)}` : "멘토 찾기",
    event: events ? `신청 ${events}` : liked ? `관심 행사 ${liked}` : "행사 둘러보기",
    pmf: mine.liked.includes("diagnosis") ? "진단 이어하기" : "자가 진단",
    investor: "투자사 찾기",
  };
}

/** 나의 우주: 아래 칸에 보여 줄 오늘의 할 일 */
function todo(mine: Mine | null, today: string, role: string) {
  const next = mine?.activity.filter(a => a.date >= today && a.status !== "완료").sort((a, b) => a.date.localeCompare(b.date))[0];
  if (next) return `${day(next.date)}${next.time ? " " + next.time : ""} · ${next.title} (${next.status})`;
  const request = mine?.activity.find(a => a.event && a.status !== "완료");
  if (request) return `행사 멘토링 요청이 ${request.status} 상태예요. 멘토가 확인하면 알려 드릴게요.`;
  if (role === "mentor" || role === "admin") return "새 상담 요청과 일정은 멘토 오피스에서 확인하세요.";
  if (role === "org") return "맡은 프로젝트의 진행 현황은 내 작업 공간에서 볼 수 있어요.";
  return "예정된 일정이 없어요. 관심 있는 공간을 골라 시작해 보세요.";
}

/** 멘토는 멘토 오피스, 운영 관리자는 멘토 오피스와 관리자 오피스로 바로 간다 (지금 쓰는 관리 화면) */
function officesOf(member: { role: string; home: string } | null | undefined) {
  if (member?.role === "mentor") return [{ id: "mentor", label: "MENTOR OFFICE", name: "멘토 오피스", href: member.home }];
  if (member?.role === "admin") return [
    { id: "mentor", label: "MENTOR OFFICE", name: "멘토 오피스", href: "/mentoring/admin" },
    { id: "admin", label: "ADMIN OFFICE", name: "관리자 오피스", href: "/mentoring/site" },
  ];
  return [];
}

type Props = {
  brain: ReturnType<typeof createScene>;
  suggestion?: Suggestion;
  subject: string;
  dismiss: () => void;
  remember: () => void;
};

export default function Universe({ brain, suggestion, subject, dismiss, remember }: Props) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof exploreSpace>>(null);
  const [active, setActive] = useState<World>();
  const [leaving, setLeaving] = useState<World>();
  const drag = useRef<{ id: number; x: number; y: number; moved: boolean }>(null);
  const wasDragged = useRef(false);
  // A suggestion for a world that is not on the map points at its parent service.
  const suggested = suggestion && (mapIds.includes(suggestion.id) ? suggestion.id : parents[suggestion.id]);
  const selected = active ?? suggested;
  const target = selected && worlds[selected];
  const member = useMember();
  const [mine, setMine] = useState<Mine | null>(null);
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });
  useEffect(() => {
    if (!member) return;
    let live = true;
    fetch("/mentoring/me/plaza?calendar=1", { credentials: "same-origin", cache: "no-store" })
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (live && d && !d.error && d.member) setMine({ liked: d.liked ?? [], schedule: d.schedule ?? [], activity: d.activity ?? [] }); })
      .catch(() => {});
    return () => { live = false; };
  }, [member]);
  const mark = member && mine ? badges(mine, today) : {};
  const offices = officesOf(member);

  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    const graph = exploreSpace(canvas.current!, brain, field.current!, suggested);
    scene.current = graph;
    const before = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    // A back-forward cache hit restores the live dialog at its last frame.
    function resume(e: PageTransitionEvent) { if (e.persisted) dismiss(); }
    window.addEventListener("pageshow", resume);
    return () => {
      window.removeEventListener("pageshow", resume);
      document.documentElement.style.overflow = before;
      graph.dispose();
      element.close();
    };
  }, [brain, suggested, dismiss]);

  function choose(id: World) {
    if (leaving) return;
    setActive(id);
    scene.current?.highlight(id);
  }

  function travel(id: World) {
    if (leaving) return;
    setLeaving(id);
    scene.current?.depart(id, () => {
      if (id === "support") dismiss();
      else {
        remember();
        // The map already flew to the world; the page change keeps dollying in.
        aim("down", innerWidth / 2, innerHeight / 2, spaceOf(id));
        router.push(spaceOf(id));
      }
    });
  }

  return (
    <dialog ref={dialog} className={styles.space} aria-label="온에어플래닛 서비스 탐색"
      data-exit={leaving} onCancel={e => { e.preventDefault(); travel("support"); }}
      onKeyDown={e => e.stopPropagation()}
      onPointerMove={e => {
        const start = drag.current;
        if (start && start.id === e.pointerId) {
          const dx = e.clientX - start.x, dy = e.clientY - start.y;
          if (!start.moved && Math.hypot(dx, dy) < 5) return;
          start.moved = true;
          start.x = e.clientX; start.y = e.clientY;
          scene.current?.rotate(dx, dy);
        } else if (e.pointerType === "mouse") {
          scene.current?.move(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1);
        }
      }}>
      <div className={styles.viewport}>
        <canvas ref={canvas} aria-hidden="true" />
        <header>
          <div className={styles.title}><LogoMark />
            {member ? <h2>MY <span>UNIVERSE</span><em>{member.name || "회원"} · {PLAZA_ROLE[member.role]}</em></h2>
              : <h2>ONAIR PLANET <span>UNIVERSE</span></h2>}</div>
          <nav aria-label="서비스 바로가기">
            {services.slice(1).map(id => <Link key={id} href={worlds[id].href} onClick={remember}>{worlds[id].name}</Link>)}
          </nav>
          {member === null && <Link className={styles.login} href={loginHref}>로그인 <small>나의 우주 열기</small></Link>}
          {offices.length > 0 && <nav className={styles.offices} aria-label="오피스">
            {offices.map(o => <Link key={o.id} data-office={o.id} href={o.href} onClick={remember}><small>{o.label}</small>{o.name}</Link>)}
          </nav>}
          <button className={styles.close} onClick={() => travel("support")} aria-label="지원사업으로 돌아가기">
            <span>지원사업으로</span> ×
          </button>
        </header>
        <div ref={field} className={styles.field} role="group" aria-label="서비스 선택"
          onPointerDown={e => {
            if (!e.isPrimary || e.button !== 0) return;
            wasDragged.current = false;
            drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
            (e.target as HTMLElement).setPointerCapture(e.pointerId);
          }}
          onPointerCancel={() => { drag.current = null; }}
          onPointerUp={() => {
            wasDragged.current = !!drag.current?.moved;
            drag.current = null;
          }}
          onClickCapture={e => {
            if (wasDragged.current && e.detail) e.stopPropagation();
          }}>
          {mapIds.map(id => (
            <button key={id} data-node={id} aria-pressed={id === selected}
              style={{ "--tone": worlds[id].tone } as React.CSSProperties}
              onPointerEnter={e => { if (e.pointerType === "mouse" && !drag.current) scene.current?.highlight(id); }}
              onPointerLeave={() => scene.current?.highlight(active)}
              onFocus={e => { if (e.target.matches(":focus-visible")) choose(id); }}
              onClick={() => id === "support" ? travel(id) : choose(id)}>
              {id === "support" && <LogoMark />}
              <span><b>{worlds[id].name}</b><small>{worlds[id].label}</small>{mark[id] && <i className={styles.mine}>{mark[id]}</i>}</span>
            </button>
          ))}
        </div>
        <footer>
          <div aria-live="polite">
            <div className={styles.eyebrow}>
              {suggestion && selected === suggested ? "추천" : target?.name ?? (member ? "오늘의 할 일" : "서비스 탐색")}
              {subject && <span>{subject}</span>}
            </div>
            <p>{suggestion && selected === suggested ? suggestion.reason : target?.description ??
              (member ? todo(mine, today, member.role) : "관심 있는 공간을 선택해 보세요. 드래그하면 입체 모형을 돌려 볼 수 있습니다.")}</p>
          </div>
          {selected && target ?
            <button className={styles.go} onClick={() => travel(selected)}>{target.action} <span>→</span></button>
            : offices[0] ? <Link className={styles.go} href={offices[0].href} onClick={remember}>{offices[0].name} 들어가기 <span>→</span></Link>
            : member ? <Link className={styles.go} href={member.home}>내 작업 공간 <span>→</span></Link>
            : <button className={styles.go} onClick={() => choose("mentor")}>멘토링 살펴보기 <span>→</span></button>}
        </footer>
      </div>
    </dialog>
  );
}
