import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { workspaceTabs, type PersonalTab } from "@/components/member/useMember";
import type { WorkspaceItem } from "../mentoring/me/plaza/workspace";
import { watchCollections } from "../onair/collections";
import { Satellite } from "@/components/ui/toggles/Satellite";
import { Icon } from "../onair/Icon";
import { MyProjects } from "./MyProjects";
import { useWorkspaceLists } from "./useWorkspaceLists";
import { emptyLists } from "./WorkspaceDialog";
import { badge, koreaToday, splitCalendar } from "./workspaceView";
import s from "./workspaceDock.module.css";

const order: PersonalTab[] = ["projects", "calendar", "saved", "history"];
const tabs = order.map(id => workspaceTabs.find(t => t.id === id)!);

function useProjectCount() {
  const [count, setCount] = useState<number>();
  useEffect(() => {
    let request: AbortController | undefined;
    async function refresh() {
      if (document.hidden) return;
      request?.abort();
      const { signal } = (request = new AbortController());
      try {
        const result = await fetch("/mentoring/me/projects", { cache: "no-store", signal });
        const data = result.ok ? await result.json() : undefined;
        if (!signal.aborted) setCount(Array.isArray(data?.projects) ? data.projects.length : undefined);
      } catch { if (!signal.aborted) setCount(undefined); }
    }
    void refresh();
    const stop = watchCollections(refresh, false);
    return () => { stop(); request?.abort(); };
  }, []);
  return count;
}

function Entry({ item, today, next }: { item: WorkspaceItem; today: string; next?: boolean }) {
  const mark = badge(item, today);
  const body = <>
    <span>
      <small>{next ? "가장 가까운 일정" : item.kind}</small>
      <strong>{item.title}</strong>
      {item.info && <em>{item.info}</em>}
    </span>
    {mark && <b>{mark}</b>}
  </>;
  const props = { className: next ? s.next : s.row, "data-past": item.past || undefined };
  if (!item.href) return <div {...props}>{body}</div>;
  return item.href.startsWith("/") ? <Link {...props} href={item.href} prefetch={false}>{body}</Link>
    : <a {...props} href={item.href} target="_blank" rel="noopener noreferrer">{body}</a>;
}

/** 내 우주 아래쪽 유리 메뉴와, 누르면 옆에서 열리는 유리판 (회원에게만 보인다) */
export function WorkspaceDock({ tab, select }: { tab: PersonalTab | undefined; select: (tab?: PersonalTab) => void }) {
  const { lists, error, retry } = useWorkspaceLists(true, !!tab);
  const projects = useProjectCount();
  const opener = useRef<HTMLButtonElement>(null);
  const today = koreaToday();
  const calendar = lists && splitCalendar(lists.calendar, today);
  const counts: Partial<Record<PersonalTab, number>> = {
    projects, calendar: calendar?.count, saved: lists?.saved.length, history: lists?.history.length,
  };

  function close() {
    select(undefined);
    opener.current?.focus({ preventScroll: true });
  }
  useEffect(() => {
    if (!tab) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector("dialog[open]")) return;
      select(undefined);
      opener.current?.focus({ preventScroll: true });
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [tab, select]);

  const current = tabs.find(t => t.id === tab);
  const items = tab && tab !== "projects" ? lists?.[tab] : undefined;
  const title = tab === "saved" ? "관심 목록" : current?.label;

  return <>
    <nav className={s.dock} aria-label="내 워크스페이스">
      {tabs.map(({ id, label, icon }) => (
        <button type="button" key={id} ref={tab === id ? opener : undefined} aria-expanded={tab === id} aria-controls="my-space"
          onClick={() => select(tab === id ? undefined : id)}>
          <Icon name={icon} size={17} />{label}<b>{counts[id] ?? ""}</b>
        </button>
      ))}
      <Satellite at={tab ?? ""} track tone="#fff" />
    </nav>
    {tab && <section id="my-space" key={tab} className={s.panel} aria-label={title}>
      <header>
        <h2>{title}</h2>
        <button type="button" aria-label="닫기" onClick={close}><Icon name="close" /></button>
      </header>
      <div className={s.body} data-lenis-prevent="" aria-live="polite">
        {tab === "projects" ? <MyProjects />
          : error ? <div className={s.message}>{error}<button type="button" onClick={retry}>다시 시도</button></div>
          : !items ? <div className={s.message} role="status">목록을 불러오는 중…</div>
          : !items.length ? <div className={s.message}><Icon name={emptyLists[tab].icon} size={30} />{emptyLists[tab].text}</div>
          : tab === "calendar" && calendar ? <>
            {calendar.next && <Entry item={calendar.next} today={today} next />}
            {calendar.ahead.map((item, i) => <Entry key={i} item={item} today={today} />)}
            {calendar.past.length > 0 && <h3>지난 일정</h3>}
            {calendar.past.map((item, i) => <Entry key={i} item={item} today={today} />)}
          </> : items.map((item, i) => <Entry key={i} item={item} today={today} />)}
      </div>
    </section>}
  </>;
}
