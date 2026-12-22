import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { workspaceTabs, type PersonalTab } from "@/components/member/useMember";
import type { Appointment } from "@/lib/mentoring/member-plaza";
import type { WorkspaceItem } from "../mentoring/me/plaza/workspace";
import { watchCollections } from "../onair/collections";
import { Icon } from "../onair/Icon";
import { MyProjects } from "./MyProjects";
import styles from "./workspaceDialog.module.css";

export type Mine = { liked: string[]; schedule: string[]; activity: Appointment[] };
export type { PersonalTab };
type Lists = Record<Exclude<PersonalTab,"projects">, WorkspaceItem[]>;
type Props = { initial: PersonalTab; onClose: () => void; onNavigate?: () => void };

function Row({ item }: { item: WorkspaceItem }) {
  const content = <>
    <div className={styles.summary}>
      <div className={styles.meta}>
        <b>{item.kind}</b>
        {item.status && <span>{item.status}</span>}
      </div>
      <strong>{item.title}</strong>
      {item.info && <p>{item.info}</p>}
    </div>
    {item.href && <Icon name="next" size={17} />}
  </>;
  if (!item.href) return <div className={styles.row}>{content}</div>;
  if (item.href.startsWith("/")) {
    return <Link className={styles.row} href={item.href} prefetch={false}>{content}</Link>;
  }
  return <a className={styles.row} href={item.href} target="_blank" rel="noopener noreferrer">{content}</a>;
}

export function WorkspaceDialog({ initial, onClose, onNavigate }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [tab, select] = useState(initial);
  const [lists, setLists] = useState<Lists>();
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);

  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  const showProjects=tab==="projects";
  useEffect(() => {
    if(showProjects) return;
    let request: AbortController | undefined;
    async function load(controller: AbortController) {
      const result = await fetch("/mentoring/me/plaza?details=1", { cache: "no-store", signal: controller.signal });
      if (!result.ok) throw Error();
      const data = await result.json();
      if (controller.signal.aborted) return;
      if (!data.member) {
        setLists(undefined);
        setError("로그인 후 다시 확인해 주세요.");
        return;
      }
      if (!Array.isArray(data.details?.saved) || !Array.isArray(data.details?.calendar)) throw Error();
      setLists({ ...data.details, history: data.details.history ?? [] });
      setError("");
    }
    function refresh() {
      if (document.hidden) return;
      request?.abort();
      const controller = new AbortController();
      request = controller;
      load(controller).catch(() => {
        if (controller.signal.aborted) return;
        setLists(undefined);
        setError("목록을 불러오지 못했어요.");
      });
    }
    refresh();
    const stop = watchCollections(refresh, true);
    return () => { stop(); request?.abort(); };
  }, [attempt,showProjects]);

  const items = tab==="projects"?undefined:lists?.[tab];
  return (
    <dialog ref={ref} className={styles.dialog} data-lenis-prevent="" aria-label="내 워크스페이스"
      onClose={e => { if (!e.currentTarget.open) onClose(); }}
      onClick={e => {
        if (e.target === e.currentTarget) e.currentTarget.close();
        else if ((e.target as Element).closest("a")) onNavigate?.();
      }}>
      <div className={styles.panel}>
        <div className={styles.top}>
          <h2>내 워크스페이스</h2>
          <button type="button" aria-label="닫기" onClick={() => ref.current?.close()}><Icon name="close" /></button>
        </div>
        <div className={styles.tabs} role="group" aria-label="목록 선택">
          {workspaceTabs.map(({id, label, icon}) => (
            <button type="button" key={id} aria-pressed={tab === id} onClick={() => select(id)}>
              <Icon name={icon} size={17} />{label}
              {lists && id!=="projects" && <span>{lists[id].length}</span>}
            </button>
          ))}
        </div>
        <div key={tab} className={styles.body} aria-live="polite">
          {showProjects ? <MyProjects/> : error ? <div className={styles.message}>{error}
            <button type="button" onClick={() => { setError(""); retry(n => n + 1); }}>다시 시도</button>
          </div> : !items ? <div className={styles.message} role="status">목록을 불러오는 중…</div>
          : !items.length ? <div className={styles.message}><Icon name={tab === "saved" ? "heart" : tab === "history" ? "check" : "calendar"} size={30}/>
            {tab === "saved" ? "아직 관심 항목이 없어요." : tab === "history" ? "행사 상담 신청, 멘토링 예약, PMF 등록과 응답이 여기에 표시돼요." : "아직 등록된 일정이 없어요."}
          </div> : <ul>{items.map((item, i) => (
            <li key={i} data-past={item.past || undefined}><Row item={item} /></li>
          ))}</ul>}
        </div>
      </div>
    </dialog>
  );
}
