"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Dawn } from "@/components/ui/toggles/Marks";
import { dateLabel, type Project } from "@/lib/mentoring/config";
import { roundName, SESSION_LOG_LIMIT, type Participant, type SessionLog } from "@/lib/mentoring/participants";
import { saveSessionLog } from "./participant-actions";

const input = "mt-1 w-full min-w-0 rounded-xl border border-ink/15 bg-white px-3 py-2 text-base font-normal outline-none focus:border-planet-ink";
const day = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric" });

/**
 * 멘토링 일지: 회차마다 다룬 내용과 다음 할 일을 적어 참가자와 공유한다. 저장하면 그 참가자의 MY에 쌓인다.
 * 멘토만 보는 '멘토 메모'와 헷갈리지 않게 다른 탭에 두고, 버튼 이름에도 공유한다고 적는다.
 */
export function SessionLogs({ project, person, rounds, logs, setLogs }: {
  project: Pick<Project, "id" | "sessions" | "plan">; person: Participant;
  /** 회차가 있는 멘토링인지. 없으면(그룹만) 멘토링 전체로 한 장만 쓴다 */
  rounds: boolean;
  logs: SessionLog[]; setLogs: (update: (current: SessionLog[]) => SessionLog[]) => void;
}) {
  const planned = rounds ? Array.from({ length: project.sessions }, (_, i) => i + 1) : [0];
  const numbers = [...new Set([...planned, ...logs.map((l) => l.no)])].sort((a, b) => a - b);
  // 처음 열 때: 마쳤는데 아직 쓰지 않은 회차, 없으면 첫 회차
  const [first] = useState(() => numbers.find((no) => !logs.some((l) => l.no === no) && person.rounds.some((r) => r.session_no === no && r.session_done)) ?? numbers[0]);
  return (
    <section aria-label="멘토링 일지" className="min-w-0 rounded-2xl border border-ink/10 bg-white p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-black">멘토링 일지</h4>
        <span className="rounded-md bg-[#e4f6ed] px-2 py-1 text-xs font-bold text-[#1d6a45]">참가자와 공유</span>
      </div>
      <div className="divide-y divide-ink/10 border-t border-ink/10">
        {numbers.map((no) => <RoundLog key={no} no={no} project={project.id} email={person.email} first={no === first}
          title={project.plan?.find((p) => p.no === no)?.title ?? ""} round={person.rounds.find((r) => r.session_no === no)}
          log={logs.find((l) => l.no === no)} change={(log) => setLogs((current) => [...current.filter((l) => l.no !== no), ...(log ? [log] : [])])} />)}
      </div>
    </section>
  );
}

function RoundLog({ no, title, round, log, first, project, email, change }: {
  no: number; title: string; round?: Participant["rounds"][number]; log?: SessionLog; first: boolean;
  project: string; email: string; change: (log: SessionLog | null) => void;
}) {
  const [covered, setCovered] = useState(log?.covered ?? "");
  const [next, setNext] = useState(log?.next ?? "");
  const [notice, setNotice] = useState<{ error?: string; text?: string }>({});
  const [busy, start] = useTransition();
  const empty = !covered.trim() && !next.trim();
  const same = covered.trim() === (log?.covered ?? "") && next.trim() === (log?.next ?? "");
  const when = [round?.date && dateLabel(round.date), round?.session_done ? "완료" : round?.status === "confirmed" ? "확정" : round ? "대기" : ""].filter(Boolean).join(" · ");

  function save(a: string, b: string) {
    setNotice({});
    start(async () => {
      try {
        const result = await saveSessionLog(project, email, no, a, b);
        if (!result.ok) return setNotice({ error: result.error });
        change(result.log ?? null);
        setCovered(result.log?.covered ?? "");
        setNext(result.log?.next ?? "");
        setNotice({ text: result.log ? "저장했습니다. 참가자의 MY에 보입니다." : "지웠습니다. 참가자의 MY에서도 사라졌습니다." });
      } catch { setNotice({ error: "멘토링 일지를 저장하지 못했습니다. 잠시 후 다시 시도해 주세요." }); }
    });
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    save(covered.trim(), next.trim());
  }
  function remove() {
    if (window.confirm(`${roundName(no)} 일지를 지울까요?\n참가자의 MY에서도 사라지며, 되돌릴 수 없습니다.`)) save("", "");
  }

  return (
    <details open={first || undefined} className="group">
      <summary className="flex min-h-13 cursor-pointer list-none flex-wrap items-center gap-x-2.5 gap-y-1 py-3 [&::-webkit-details-marker]:hidden">
        <b className="text-sm font-black">{roundName(no)}</b>
        {title && <span className="min-w-0 wrap-anywhere text-sm font-semibold">{title}</span>}
        {when && <span className="text-xs text-mute">{when}</span>}
        <span className="ml-auto flex items-center gap-2">
          <span className={`text-xs font-bold ${log ? "text-[#1d6a45]" : "text-mute"}`}>{log ? `공유 중 · ${day.format(new Date(log.updated))}` : "작성 전"}</span>
          <Dawn size={20} />
        </span>
      </summary>
      <form onSubmit={submit} className="pb-4">
        <label className="block text-xs font-bold">다룬 내용
          <textarea className={input} rows={5} maxLength={SESSION_LOG_LIMIT.covered} value={covered} onChange={(e) => { setCovered(e.target.value); setNotice({}); }} placeholder="예: 고객 인터뷰 5건 정리, 첫 고객을 병원 원무과로 좁힘" />
        </label>
        <label className="mt-3 block text-xs font-bold">다음 할 일
          <textarea className={input} rows={3} maxLength={SESSION_LOG_LIMIT.next} value={next} onChange={(e) => { setNext(e.target.value); setNotice({}); }} placeholder="예: 다음 회차까지 인터뷰 질문지 수정" />
        </label>
        <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
          <span className="mr-auto text-xs font-semibold">
            {notice.error ? <span role="alert" className="text-[#9a3030]">{notice.error}</span> : notice.text && <span role="status" className="text-[#1d6a45]">{notice.text}</span>}
          </span>
          {log && <button type="button" disabled={busy} onClick={remove} className="inline-flex min-h-10 items-center rounded-xl px-3 text-xs font-bold text-[#9a3030] hover:bg-[#fdecec] disabled:opacity-60">일지 지우기</button>}
          <button type="submit" disabled={busy || same || empty} className="inline-flex min-h-10 items-center justify-center rounded-xl bg-planet-ink px-3.5 text-xs font-bold text-white hover:brightness-110 disabled:opacity-60">{busy ? "저장 중…" : "저장하고 공유"}</button>
        </div>
      </form>
    </details>
  );
}
