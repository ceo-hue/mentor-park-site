"use client";

import { useEffect, useOptimistic, useRef, useState, useTransition, type FormEvent } from "react";
import { dateLabel, slotLabel, type Project } from "@/lib/mentoring/config";
import type { Participant, ParticipantMaterial } from "@/lib/mentoring/participants";
import { markSession } from "../project-actions";
import { loadParticipantWorkspace, sendParticipantNotice } from "./participant-actions";
import { ParticipantPreparation } from "./ParticipantPreparation";
import { PendingButton } from "./PendingButton";
import { ScheduleFields, ScheduleToggle, sendButtonLabel } from "./SendTiming";

type CardProject = Pick<Project, "id" | "name" | "sessions" | "status">;
const outline = "inline-flex min-h-10 items-center justify-center rounded-xl border border-ink/15 bg-white px-3 text-xs font-bold hover:border-planet-ink disabled:opacity-60";
const primary = "inline-flex min-h-10 items-center justify-center rounded-xl bg-planet-ink px-3.5 text-xs font-bold text-white hover:brightness-110 disabled:opacity-60";
const field = "mt-1.5 w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-base font-normal outline-none focus:border-planet-ink";

function sessionStatus(booking?: Participant["rounds"][number]) {
  if (!booking) return { label: "미신청", tone: "bg-sky-0 text-mute" };
  if (booking.session_done) return { label: "완료", tone: "bg-[#e7f6ee] text-[#1d6a45]" };
  if (booking.status === "confirmed") return { label: "확정", tone: "bg-sky-1 text-planet-ink" };
  return { label: "대기", tone: "bg-[#fff3de] text-[#855919]" };
}

export function ParticipantCards({ project, participants, today, mailReady }: { project: CardProject; participants: Participant[]; today: string; mailReady: boolean }) {
  const [selected, setSelected] = useState<string | null>(null);
  const person = participants.find((entry) => entry.email === selected);

  return (
    <div className="@container">
      <ul className="grid grid-cols-1 gap-2.5 min-[460px]:grid-cols-2 @min-[36rem]:grid-cols-3 @min-[49rem]:grid-cols-5">
        {participants.map((entry) => {
          const rounds = new Map(entry.rounds.map((round) => [round.session_no, round]));
          const finished = entry.rounds.filter((round) => round.session_done).length;
          const next = entry.rounds.find((round) => !round.session_done && round.status === "confirmed" && round.date >= today);
          const firstOpen = Array.from({ length: project.sessions }, (_, i) => i + 1).find((n) => !rounds.get(n)?.session_done) ?? project.sessions;
          const start = Math.min(firstOpen, Math.max(1, project.sessions - 2));
          return <li key={entry.email} className="min-w-0">
            <button type="button" onClick={() => setSelected(entry.email)} aria-haspopup="dialog" aria-label={`${entry.name} 참가자 상세`} className="flex min-h-33 w-full min-w-0 flex-col gap-1.5 rounded-xl border border-ink/10 bg-white p-2.5 text-left transition-colors hover:border-planet-ink focus-visible:outline-2 focus-visible:outline-planet-ink sm:p-3">
              <span className="flex w-full flex-wrap items-baseline justify-between gap-x-1.5">
                <span className="min-w-0 wrap-anywhere text-sm font-black">{entry.name}</span>
                <span className="shrink-0 text-[11px] font-bold tabular-nums text-planet-ink">{finished}/{project.sessions}회 완료</span>
              </span>
              <span className="block w-full min-w-0 space-y-0.5 text-[11px] leading-snug">
                <span className="block truncate font-semibold text-ink">{entry.company || "회사명 미등록"}</span>
                <span className="block truncate text-mute">{entry.item || "아이템명 미등록"}</span>
              </span>
              <span className="grid w-full grid-cols-3 gap-1">
                {Array.from({ length: Math.min(3, project.sessions) }, (_, i) => {
                  const number = i + start;
                  const status = sessionStatus(rounds.get(number));
                  return <span key={number} className={`flex min-w-0 flex-col items-center rounded-md px-0.5 py-1 text-[10px] font-bold leading-tight ${status.tone}`}><span>{number}회</span><span>{status.label}</span></span>;
                })}
              </span>
              {next && <span className="mt-auto text-[11px] text-mute">다음 {dateLabel(next.date)} {slotLabel(next.hour).slice(0, 5)}</span>}
            </button>
          </li>;
        })}
      </ul>
      {person && <ParticipantDialog key={person.email} project={project} person={person} mailReady={mailReady} onClose={() => setSelected(null)} />}
    </div>
  );
}

function ParticipantDialog({ project, person, mailReady, onClose }: { project: CardProject; person: Participant; mailReady: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [view, setView] = useState<"info" | "prep" | "mail">("info");
  const [workspace, setWorkspace] = useState<Awaited<ReturnType<typeof loadParticipantWorkspace>> | null>(null);
  const [loading, startLoading] = useTransition();
  const setFiles = (update: (files: ParticipantMaterial[]) => ParticipantMaterial[]) => setWorkspace((current) => current ? { ...current, materials: update(current.materials ?? []) } : current);

  useEffect(() => { if (dialog.current && !dialog.current.open) dialog.current.showModal(); }, []);

  function openView(next: "info" | "prep" | "mail") {
    setView(next);
    if (next === "info" || workspace?.ok || loading) return;
    startLoading(async () => {
      try { setWorkspace(await loadParticipantWorkspace(project.id, person.email)); }
      catch { setWorkspace({ error: "메모와 자료를 불러오지 못했습니다." }); }
    });
  }

  return (
    <dialog ref={dialog} onClose={onClose} aria-label={`${person.name} 참가자 상세`} className="m-auto max-h-[calc(100dvh-2rem)] w-[min(46rem,calc(100%-1.5rem))] max-w-none overflow-y-auto rounded-3xl border border-ink/10 bg-white p-0 text-ink shadow-xl backdrop:bg-ink/45">
      <header className="holo holo-dots flex items-start justify-between gap-3 rounded-t-[inherit] border-b border-ink/10 px-4 py-4 sm:px-6">
        <div><p className="text-xs font-bold text-planet-ink">{project.name}</p><h3 className="mt-1 text-xl font-black">{person.name}</h3></div>
        <button type="button" onClick={() => dialog.current?.close()} className={outline}>닫기</button>
      </header>
      <div className="p-4 sm:p-6">
        {view !== "mail" && <nav aria-label="참가자 상세 메뉴" className="mb-4 flex flex-wrap gap-2 border-b border-ink/10 pb-2">
          {([["info", "참가자 정보"], ["prep", "메모·자료"]] as const).map(([id, label]) => <button
            onClick={() => openView(id)} aria-pressed={view === id} type="button" key={id}
            className={`min-h-10 rounded-xl px-3 text-sm font-bold ${view === id ? "holo text-planet-ink" : "text-mute hover:bg-sky-0"}`}>{label}</button>)}
        </nav>}
        {view === "info" && <>
          <dl className="grid grid-cols-1 gap-3 rounded-2xl bg-sky-0 p-4 min-[380px]:grid-cols-2">
            {[["회사명", person.company], ["아이템명", person.item], ["이메일", person.email], ["연락처", person.phone]].map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-xs font-bold text-mute">{label}</dt><dd className="mt-0.5 wrap-anywhere text-sm font-semibold">{value || "미등록"}</dd></div>)}
          </dl>
          <button className={`${primary} mt-3`} type="button" onClick={() => openView("mail")}>안내 메일 쓰기</button>
          <h4 className="mt-5 text-sm font-black">회차 진행</h4>
          <ul className="mt-2 divide-y divide-ink/10 border-y border-ink/10">
            {Array.from({ length: project.sessions }, (_, i) => <SessionRow key={i} no={i + 1} booking={person.rounds.find((round) => round.session_no === i + 1)} />)}
          </ul>
        </>}
        {view === "prep" && !workspace?.ok && <div className="flex flex-wrap items-center gap-2 text-sm text-mute">
          <p role={workspace?.error ? "alert" : "status"}>{loading || !workspace ? "메모와 자료를 불러오는 중입니다." : workspace.error}</p>
          {workspace?.error && <button type="button" className={outline} onClick={() => openView("prep")}>다시 시도</button>}
        </div>}
        {workspace?.ok && <div hidden={view !== "prep"}><ParticipantPreparation project={project.id} email={person.email} note={workspace.note ?? ""} files={workspace.materials ?? []} sharePath={workspace.sharePath ?? ""} setFiles={setFiles} /></div>}
        {view === "mail" && <ParticipantMail project={project} person={person} mailReady={mailReady} canShare={Boolean(workspace?.materials?.some((file) => file.shared))} loadingFiles={loading} onBack={() => setView("info")} />}
      </div>
    </dialog>
  );
}

/** 회차 한 줄. 완료 표시는 누르는 순간 화면에 먼저 바뀌고, 저장은 뒤에서 (실패하면 원래대로) */
function SessionRow({ no, booking }: { no: number; booking?: Participant["rounds"][number] }) {
  const [done, setDone] = useOptimistic(booking?.session_done ?? false);
  const status = sessionStatus(booking && { ...booking, session_done: done });
  return <li className="flex flex-wrap items-center justify-between gap-3 py-2.5">
    <div><strong className="text-sm">{no}회차</strong>{booking && <p className="text-xs text-mute">{dateLabel(booking.date)} · {slotLabel(booking.hour)}</p>}</div>
    <div className="flex flex-wrap items-center gap-2">
      <span className={`rounded-md px-2 py-1 text-xs font-bold ${status.tone}`}>{booking?.status === "requested" ? "확인 대기" : status.label}</span>
      {booking?.status === "confirmed" && <PendingButton
        action={async (form) => { setDone(!done); await markSession(form); }}
        fields={{ id: booking.id, done: done ? "0" : "1" }}
        className={outline} pendingText="저장 중…">{done ? "완료 해제" : "완료 표시"}</PendingButton>}
    </div>
  </li>;
}

function ParticipantMail({ project, person, mailReady, canShare, loadingFiles, onBack }: { project: CardProject; person: Participant; mailReady: boolean; canShare: boolean; loadingFiles: boolean; onBack: () => void }) {
  const [result, setResult] = useState<{ error?: string; ok?: boolean; scheduled?: string }>({});
  const [sendAt, setSendAt] = useState("");
  const [pending, start] = useTransition();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || result.ok) return;
    const data = new FormData(event.currentTarget);
    setResult({});
    start(async () => {
      try { setResult(await sendParticipantNotice(project.id, person.email, String(data.get("subject") ?? ""), String(data.get("message") ?? ""), data.get("share") === "on", sendAt || undefined)); }
      catch { setResult({ error: "메일을 보내지 못했습니다." }); }
    });
  }
  return (
    <form onSubmit={submit} className="space-y-3">
      <h4 className="text-base font-black">개인 안내 메일</h4>
      <div className="rounded-xl bg-sky-0 p-3"><span className="block text-xs font-bold text-mute">받는 사람</span><p className="mt-1 wrap-anywhere text-sm font-bold">{person.name} &lt;{person.email}&gt;</p></div>
      <label className="block text-sm font-bold">제목<input name="subject" required maxLength={200} defaultValue={`[온에어플래닛] ${project.name} 멘토링 안내`} className={field} /></label>
      <label className="block text-sm font-bold">안내 내용<textarea name="message" required maxLength={6000} rows={5} defaultValue={`${person.name} 대표님, 안녕하세요.\n${project.name} 멘토링 안내드립니다.\n${project.status === "active" ? "메일 아래 일정 링크에서 멘토링 일정을 확인해 주세요.\n" : ""}감사합니다.`} className={field} /></label>
      {canShare && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="share" className="size-4 accent-planet-ink" /> 이 참가자에게 공유된 자료 링크 포함</label>}
      {loadingFiles && <p className="text-xs text-mute">공유 자료를 확인하는 중입니다.</p>}
      {!mailReady && <p className="text-sm text-mute">서버에 메일 발송 설정이 필요합니다.</p>}
      {result.error && <p role="alert" className="text-sm font-semibold text-[#9a3030]">{result.error}</p>}
      {result.ok && <p role="status" className="text-sm font-semibold text-[#1d6a45]">{result.scheduled ? `${person.name} 대표님께 ${result.scheduled}에 보내도록 예약했습니다.` : `${person.name} 대표님께 메일을 보냈습니다.`}</p>}
      <div className="flex flex-wrap justify-end gap-2"><button className={outline} type="button" onClick={onBack} disabled={pending}>참가자 정보</button><button className={primary} type="submit" disabled={!mailReady || loadingFiles || pending || result.ok}>{pending ? "발송 중…" : sendButtonLabel(sendAt, "안내 메일 보내기")}</button>{mailReady && !result.ok && <ScheduleToggle value={sendAt} onChange={setSendAt} disabled={pending} shape="inline-flex min-h-10 items-center justify-center rounded-xl px-3 text-xs font-bold" />}</div>
      {mailReady && !result.ok && <ScheduleFields value={sendAt} onChange={setSendAt} disabled={pending} />}
    </form>
  );
}
