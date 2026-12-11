"use client";

import type { FilesMailProps } from "./FilesMailPanel";
import { MailComposer, type InviteKit } from "./ProjectMailPanel";
import { CenterDialog } from "./CenterDialog";
import type { MentorDocument } from "@/lib/mentoring/documents";
import { useEffect, useOptimistic, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { bookingTimeLabel, dateLabel, isGroupRound, slotLabel, type Project } from "@/lib/mentoring/config";
import type { Participant, ParticipantMaterial } from "@/lib/mentoring/participants";
import { addParticipants, markSession, removeParticipant, saveParticipant, type ParticipantInput } from "../project-actions";
import { loadParticipantWorkspace, sendParticipantNotice } from "./participant-actions";
import { ParticipantPreparation } from "./ParticipantPreparation";
import { PendingButton } from "./PendingButton";
import { ScheduleFields, ScheduleToggle, sendButtonLabel } from "./SendTiming";
import { PhoneLinks } from "./PhoneLinks";

/** 참가자 보드에서 체크한 사람에게 메일 보내기의 재료. invite가 없으면(완료한 프로젝트) 신청·회차 안내 없이 일반 안내만 */
type BulkKit = { files: FilesMailProps; invite?: InviteKit };
/** 보드 위 줄의 프로젝트 도구 (프로젝트 설정 · 담당자 공유): 누르면 화면 가운데 창으로 열린다 */
export type ProjectTool = { id: string; label: string; icon: string; hint: string; badge?: string; node: ReactNode };
/** library: 설정 → 자료함 (참가자 자료에 가져오기), mentor: 자료함 주인 */
type CardProject = Pick<Project, "id" | "name" | "sessions" | "status"> & { plan?: Project["plan"]; mentor?: string; library?: MentorDocument[] | null };
const outline = "inline-flex min-h-10 items-center justify-center rounded-xl border border-ink/15 bg-white px-3 text-xs font-bold hover:border-planet-ink disabled:opacity-60";
const primary = "inline-flex min-h-10 items-center justify-center rounded-xl bg-planet-ink px-3.5 text-xs font-bold text-white hover:brightness-110 disabled:opacity-60";
const field = "mt-1.5 w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-base font-normal outline-none focus:border-planet-ink";

/**
 * 회차 상태 칸. 색만이 아니라 모양으로도 단계가 읽힌다:
 * 미신청 = 흰 바탕 파란 테두리(빈 자리) → 대기 = 주황 점선 → 확정 = 초록 채움 → 완료 = 홀로그램 바탕 + ✓
 */
function sessionStatus(booking?: Participant["rounds"][number]) {
  if (!booking) return { label: "미신청", tone: "border-planet/45 bg-white text-planet-ink", group: "text-[#5b3fb5]" };
  if (booking.session_done) return { label: "✓ 완료", tone: "holo border-white text-planet-ink shadow-sm", group: "text-[#5b3fb5]" };
  if (booking.status === "confirmed") return { label: "확정", tone: "border-[#1f8a5b] bg-[#1f8a5b] text-white", group: "text-white/85" };
  return { label: "대기", tone: "border-dashed border-[#d99a2b] bg-[#fff6e5] text-[#8a5a12]", group: "text-[#5b3fb5]" };
}

/** 다음 일정까지 남은 날: D-DAY, D-3 */
function dday(date: string, today: string) {
  const days = Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  return days <= 0 ? "D-DAY" : `D-${days}`;
}

/**
 * 참가자 카드 목록. 카드를 누르면 정보 수정·메모·자료·안내 메일, 끝의 '+ 참가자 추가'로 명단에 사람을 더한다.
 * showRounds=false(그룹 멘토링만 하는 프로젝트)면 회차 진행 칸을 감춘다.
 */
export function ParticipantCards({ project, participants, today, mailReady, showRounds = true, bulk, tools = [] }: { project: CardProject; participants: Participant[]; today: string; mailReady: boolean; showRounds?: boolean; /** 카드를 체크해 메일 보내기 (명단이 있을 때) */ bulk?: BulkKit; tools?: ProjectTool[] }) {
  const [tool, setTool] = useState<string | null>(null);
  const openTool = tools.find((t) => t.id === tool);
  const [selected, setSelected] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const person = participants.find((entry) => entry.email === selected);
  // 체크한 참가자 (이메일) · 열린 보내기 칸
  const [checked, setChecked] = useState<string[]>([]);
  // 메일 보내기 창: 열 때 체크한 사람
  const [sending, setSending] = useState<string[] | null>(null);
  const allChecked = participants.length > 0 && checked.length === participants.length;
  const toggle = (email: string) => setChecked((x) => (x.includes(email) ? x.filter((y) => y !== email) : [...x, email]));

  // 그룹 회차가 있으면 칸에 그룹 이름을 넣고, 같은 팀(팀 회차가 없으면 첫 시간대 그룹)끼리 묶어 보인다
  const groupRound = (project.plan ?? []).filter(isGroupRound).sort((a, b) => Number(a.group_type === "slot") - Number(b.group_type === "slot") || a.no - b.no)[0];
  const bucketOf = (entry: Participant) => (groupRound ? entry.rounds.find((r) => r.session_no === groupRound.no && r.group)?.group ?? "" : "");
  const names = groupRound && showRounds ? [...new Set(participants.map(bucketOf).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ko")) : [];
  const word = groupRound?.group_type === "slot" ? "그룹" : "팀";
  const buckets = names.length
    ? [
        ...names.map((n) => ({ key: n, label: `${groupRound!.group_type === "slot" ? `${groupRound!.no}회차 ` : ""}${n}`, people: participants.filter((p) => bucketOf(p) === n) })),
        { key: "", label: `아직 ${word} 없음`, people: participants.filter((p) => !bucketOf(p)) },
      ]
    : [{ key: "all", label: "", people: participants }];
  const card = (entry: Participant) => {
      const rounds = new Map(entry.rounds.map((round) => [round.session_no, round]));
      const next = entry.rounds.filter((round) => !round.session_done && round.status === "confirmed" && round.date >= today && round.hour >= 0).sort((a, b) => a.date.localeCompare(b.date) || a.hour - b.hour)[0];
      const firstOpen = Array.from({ length: project.sessions }, (_, i) => i + 1).find((n) => !rounds.get(n)?.session_done) ?? project.sessions;
      const start = Math.min(firstOpen, Math.max(1, project.sessions - 2));
      return <li key={entry.email} className="relative min-w-0">
        <MailToggle label={`${entry.name}에게 메일 보내기`} checked={checked.includes(entry.email)} onChange={() => toggle(entry.email)} className="absolute right-1.5 top-1.5 z-1" />
        <button type="button" onClick={() => setSelected(entry.email)} aria-haspopup="dialog" aria-label={`${entry.name} 참가자 상세`} className={`flex h-full min-h-24 w-full min-w-0 flex-col gap-1.5 rounded-xl border bg-white p-2.5 text-left transition-colors hover:border-planet-ink focus-visible:outline-2 focus-visible:outline-planet-ink sm:p-3 ${checked.includes(entry.email) ? "border-planet-ink/50" : "border-ink/10"}`}>
          {/* 이름 옆에 회사명, 아래 한 줄에 아이템명. 비어 있으면 '미등록' 대신 자리를 비운다 */}
          <span className="mr-9 flex min-w-0 items-baseline gap-1.5">
            <span className="shrink-0 text-sm font-black">{entry.name}</span>
            {entry.company && <span className="min-w-0 truncate text-[11px] font-semibold text-mute" title={entry.company}>{entry.company}</span>}
          </span>
          {entry.item && <span className="block w-full min-w-0 truncate text-[11px] leading-snug text-ink/80" title={entry.item}>{entry.item}</span>}
          {showRounds && <span className="grid w-full grid-cols-3 gap-1">
            {Array.from({ length: Math.min(3, project.sessions) }, (_, i) => {
              const number = i + start;
              const round = rounds.get(number);
              const status = sessionStatus(round);
              return <span key={number} className={`flex min-w-0 flex-col items-center rounded-lg border-[1.5px] px-0.5 py-1 text-[10px] font-bold leading-tight ${status.tone}`}><span className="font-black">{number}회</span>{round?.group && <span className={`max-w-full truncate ${status.group}`} title={round.group}>{round.group}</span>}<span>{status.label}</span></span>;
            })}
          </span>}
          {showRounds && next && <span className={`mt-auto flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-bold ${next.date === today ? "bg-planet-ink text-white" : "bg-sky-1 text-planet-ink"}`}>
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="5" width="16" height="16" rx="2" /><path d="M16 3v4M8 3v4M4 11h16" /></svg>
            <span className="min-w-0 flex-1 truncate" title={`${next.session_no}회 · ${dateLabel(next.date)} ${slotLabel(next.hour).slice(0, 5)}`}>{dateLabel(next.date).replace(/(\d+)월 (\d+)일 \((.)\)/, "$1/$2($3)")} {slotLabel(next.hour).slice(0, 5)} · {next.session_no}회</span>
            <span className={`shrink-0 rounded-full px-1.5 text-[10px] font-black tabular-nums ${next.date === today ? "bg-white text-planet-ink" : "bg-planet-ink text-white"}`}>{dday(next.date, today)}</span>
          </span>}
        </button>
      </li>;
  };

  return (
    <div className="@container">
      {(participants.length > 0 || tools.length > 0) && (
        <div className="mb-2.5 flex flex-wrap items-center gap-2 rounded-xl border border-ink/10 bg-white px-3 py-2">
          {participants.length > 0 && <span className="flex items-center gap-2 text-xs font-black">
            <MailToggle all label="전체에게 메일 보내기" checked={allChecked} mixed={checked.length > 0 && !allChecked} onChange={() => setChecked(allChecked ? [] : participants.map((p) => p.email))} />
            전체 선택 <span className="font-semibold text-mute">{checked.length}/{participants.length}명</span>
          </span>}
          <span className="ml-auto flex flex-wrap justify-end gap-1.5">
            {tools.map((t) => (
              <button key={t.id} type="button" onClick={() => setTool(t.id)} className={`${outline} gap-1.5`}>
                <span aria-hidden="true">{t.icon}</span>
                {t.label}
                {t.badge && <span className="rounded-full bg-sky-0 px-1.5 text-[10px] tabular-nums text-mute">{t.badge}</span>}
              </button>
            ))}
            {bulk && <button type="button" disabled={!checked.length} onClick={() => setSending(checked)} className={primary}>✉ 메일 보내기{checked.length ? ` (${checked.length}명)` : ""}</button>}
          </span>
        </div>
      )}
      {buckets.map((bucket, k) => (
        <div key={bucket.key} className={k ? "mt-4" : ""}>
          {bucket.label && <p className="mb-1.5 flex items-baseline gap-2 text-sm font-black">{bucket.label}<span className="text-xs font-semibold text-mute">{bucket.people.length}명</span></p>}
          <ul className="grid grid-cols-1 gap-2.5 min-[460px]:grid-cols-2 @min-[36rem]:grid-cols-3 @min-[49rem]:grid-cols-5">
            {bucket.people.map(card)}
            {k === buckets.length - 1 && (
            <li className="min-w-0">
              <button type="button" onClick={() => setAdding(true)} aria-haspopup="dialog" className={`flex w-full min-w-0 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-planet-ink/35 bg-sky-0/60 p-3 text-center text-planet-ink transition-colors hover:border-planet-ink hover:bg-sky-1 h-full ${showRounds ? "min-h-24" : "min-h-20"}`}>
                <span aria-hidden="true" className="text-xl leading-none">+</span>
                <span className="text-xs font-black">참가자 추가</span>
              </button>
            </li>
            )}
          </ul>
        </div>
      ))}
      {sending && bulk && (
        <CenterDialog title={<>✉ 메일 보내기 <span className="text-sm font-semibold text-mute">· 체크한 {sending.length}명</span></>} label="메일 보내기" onClose={() => setSending(null)}>
          {(() => {
            const onRoster = new Set(bulk.files.people.map((p) => p.email.trim().toLowerCase()));
            const off = participants.filter((p) => sending.includes(p.email) && !onRoster.has(p.email));
            return off.length > 0 && <p className="mb-3 rounded-lg bg-[#fff5e4] px-2.5 py-1.5 text-xs font-semibold text-[#865510]">프로젝트 명단에 없는 {off.map((p) => p.name).join(", ")}은(는) 메일 받는 사람에서 빠집니다. &lsquo;+ 참가자 추가&rsquo;로 명단에 넣으면 함께 보낼 수 있습니다.</p>;
          })()}
          <MailComposer
            files={bulk.files}
            invite={bulk.invite}
            emails={sending}
          />
        </CenterDialog>
      )}
      {openTool && (
        <CenterDialog key={openTool.id} wide label={openTool.label} title={<><span aria-hidden="true">{openTool.icon}</span> {openTool.label}</>} hint={openTool.hint} onClose={() => setTool(null)}>
          <div className="@container">{openTool.node}</div>
        </CenterDialog>
      )}
      {person && <ParticipantDialog key={person.email} project={project} person={person} mailReady={mailReady} showRounds={showRounds} bulk={bulk} onClose={() => setSelected(null)} />}
      {adding && <AddParticipantsDialog projectId={project.id} onClose={() => setAdding(false)} />}
    </div>
  );
}

function ParticipantDialog({ project, person, mailReady, showRounds, bulk, onClose }: { project: CardProject; person: Participant; mailReady: boolean; showRounds: boolean; bulk?: BulkKit; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [view, setView] = useState<"info" | "prep" | "mail">("info");
  // 명단에 있는 사람: 카드에서 바로 고른 메일 종류
  const onRoster = Boolean(bulk?.files.people.some((p) => p.email.trim().toLowerCase() === person.email));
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
        <div className="min-w-0">
          <p className="text-xs font-bold text-planet-ink">{project.name}</p>
          <h3 className="mt-1 text-xl font-black">{person.name}</h3>
          {(person.item || person.company) && <p className="mt-0.5 truncate text-xs font-semibold text-mute">{[person.item, person.company].filter(Boolean).join(" · ")}</p>}
        </div>
        <div className="flex shrink-0 flex-wrap justify-end gap-2">
          {view !== "mail" && <button className={primary} type="button" onClick={() => openView("mail")}>✉ 메일 보내기</button>}
          <button type="button" onClick={() => dialog.current?.close()} className={outline}>닫기</button>
        </div>
      </header>
      <div className="p-4 sm:p-6">
        {view !== "mail" && <nav aria-label="참가자 상세 메뉴" className="mb-4 flex flex-wrap gap-2 border-b border-ink/10 pb-2">
          {([["info", "참가자 정보"], ["prep", "메모·자료"]] as const).map(([id, label]) => <button
            onClick={() => openView(id)} aria-pressed={view === id} type="button" key={id}
            className={`min-h-10 rounded-xl px-3 text-sm font-bold ${view === id ? "holo text-planet-ink" : "text-mute hover:bg-sky-0"}`}>{label}</button>)}
        </nav>}
        {view === "info" && <>
          <ParticipantInfoForm projectId={project.id} person={person} onGone={() => dialog.current?.close()} />
          {showRounds && <section className={`${panel} mt-4`}>
          <h4 className={heading}>회차 진행</h4>
          <ul className="divide-y divide-ink/10">
            {Array.from({ length: project.sessions }, (_, i) => {
              const plan = project.plan?.find((p) => p.no === i + 1);
              return <SessionRow key={i} no={i + 1} booking={person.rounds.find((round) => round.session_no === i + 1)} kind={isGroupRound(plan) ? (plan!.group_type === "slot" ? "시간대 그룹" : "팀") : undefined} />;
            })}
          </ul>
          </section>}
        </>}
        {view === "prep" && !workspace?.ok && <div className="flex flex-wrap items-center gap-2 text-sm text-mute">
          <p role={workspace?.error ? "alert" : "status"}>{loading || !workspace ? "메모와 자료를 불러오는 중입니다." : workspace.error}</p>
          {workspace?.error && <button type="button" className={outline} onClick={() => openView("prep")}>다시 시도</button>}
        </div>}
        {workspace?.ok && <div hidden={view !== "prep"}><ParticipantPreparation project={project.id} email={person.email} note={workspace.note ?? ""} files={workspace.materials ?? []} sharePath={workspace.sharePath ?? ""} setFiles={setFiles} library={project.library ?? null} mentor={project.mentor ?? ""} /></div>}
        {/* 명단에 있는 사람은 프로젝트 메일 보내기(이 사람만 체크)와 같은 화면, 명단 밖이면 개인 안내 메일 */}
        {view === "mail" && (bulk && onRoster
          ? loading
            ? <p className="text-sm text-mute">공유 자료를 확인하는 중입니다.</p>
            : <div><h4 className="mb-2 text-base font-black">{person.name}에게 ✉ 메일 보내기</h4><MailComposer files={bulk.files} invite={bulk.invite} emails={[person.email]} initialShare={Boolean(workspace?.materials?.some((file) => file.shared))} /><button className={`${outline} mt-3`} type="button" onClick={() => setView("info")}>참가자 정보</button></div>
          : <ParticipantMail project={project} person={person} mailReady={mailReady} canShare={Boolean(workspace?.materials?.some((file) => file.shared))} loadingFiles={loading} onBack={() => setView("info")} />)}
      </div>
    </dialog>
  );
}

/** 참가자 상세의 칸: 정보와 회차 진행이 같은 틀·같은 제목을 쓴다 */
const panel = "rounded-2xl border border-ink/10 bg-white p-4 sm:p-5";
const heading = "mb-3 text-sm font-black text-ink";
const cell = "mt-1 w-full min-w-0 rounded-lg border border-ink/15 bg-white px-2.5 py-1.5 text-sm font-normal outline-none focus:border-planet-ink read-only:bg-sky-0 read-only:text-mute";

/** 참가자 정보 고치기 (명단에 저장). 신청한 사람은 이메일을 바꾸거나 명단에서 뺄 수 없다 */
function ParticipantInfoForm({ projectId, person, onGone }: { projectId: string; person: Participant; onGone: () => void }) {
  const [v, setV] = useState<ParticipantInput>({ name: person.name, email: person.email, phone: person.phone, company: person.company, item: person.item });
  const [state, setState] = useState<{ error?: string; ok?: boolean }>({});
  const [pending, start] = useTransition();
  const booked = person.rounds.length > 0;
  const set = (k: keyof ParticipantInput) => (e: { target: { value: string } }) => { setV((x) => ({ ...x, [k]: e.target.value })); setState({}); };
  const field = (k: keyof ParticipantInput, label: string, ph: string) => (
    <label className="block min-w-0 text-xs font-bold text-mute">
      {label}
      <input value={v[k] ?? ""} onChange={set(k)} placeholder={ph} readOnly={k === "email" && booked} type={k === "email" ? "email" : "text"} maxLength={k === "name" ? 40 : k === "phone" ? 30 : 120} className={cell} />
    </label>
  );
  return (
    <form
      className={panel}
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await saveParticipant(projectId, person.email, v);
          setState(r);
          if (r.ok && v.email.trim().toLowerCase() !== person.email) onGone();
        });
      }}
    >
      <h4 className={heading}>사업 정보</h4>
      <div className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2">
        {field("item", "아이템명", "아이템명")}
        {field("company", "회사명", "회사명")}
      </div>
      <h4 className={`${heading} mt-5 border-t border-ink/10 pt-4`}>참가자</h4>
      <div className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)_minmax(0,1.4fr)]">
        {field("name", "이름 *", "이름")}
        <div className="min-w-0">
          {field("phone", "연락처", "010-0000-0000")}
          {person.phone && <PhoneLinks phone={person.phone} name={person.name} className="mt-2" />}
        </div>
        <div className="min-w-0 min-[380px]:col-span-2 sm:col-span-1">
          {field("email", "이메일 *", "이메일")}
          {booked && <p className="mt-1.5 text-[11px] leading-snug text-mute">신청한 참가자라 이메일은 바꿀 수 없고 명단에서 뺄 수도 없습니다.</p>}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-ink/10 pt-4">
        {state.error && <span role="alert" className="mr-auto text-xs font-semibold text-[#9a3030]">{state.error}</span>}
        {state.ok && <span role="status" className="mr-auto text-xs font-semibold text-[#1d6a45]">저장했습니다.</span>}
        {!booked && (
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              if (!window.confirm(`${person.name} 님을 명단에서 뺄까요?`)) return;
              start(async () => {
                const r = await removeParticipant(projectId, person.email);
                setState(r);
                if (r.ok) onGone();
              });
            }}
            className="inline-flex min-h-10 items-center rounded-xl px-3 text-xs font-bold text-mute hover:text-[#b33d3d] disabled:opacity-60"
          >
            명단에서 빼기
          </button>
        )}
        <button type="submit" disabled={pending} className={primary}>{pending ? "저장 중…" : "정보 저장"}</button>
      </div>
    </form>
  );
}

/** '+ 참가자 추가': 여러 명을 한 번에 적어 명단에 더한다 */
function AddParticipantsDialog({ projectId, onClose }: { projectId: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const blank = (): ParticipantInput & { key: number } => ({ key: Math.random(), name: "", email: "", phone: "", company: "", item: "" });
  const [rows, setRows] = useState(() => [blank(), blank(), blank()]);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  useEffect(() => { if (dialog.current && !dialog.current.open) dialog.current.showModal(); }, []);
  const set = (key: number, k: keyof ParticipantInput, value: string) => { setRows((x) => x.map((r) => (r.key === key ? { ...r, [k]: value } : r))); setError(""); };
  const cols: [keyof ParticipantInput, string, string][] = [["name", "이름 *", "이름"], ["email", "이메일 *", "이메일"], ["phone", "연락처", "010-0000-0000"], ["company", "회사명", "회사명"], ["item", "아이템명", "아이템명"]];
  return (
    <dialog ref={dialog} onClose={onClose} aria-label="참가자 추가" className="m-auto max-h-[calc(100dvh-2rem)] w-[min(60rem,calc(100%-1.5rem))] max-w-none overflow-y-auto rounded-3xl border border-ink/10 bg-white p-0 text-ink shadow-xl backdrop:bg-ink/45">
      <header className="holo holo-dots flex items-start justify-between gap-3 rounded-t-[inherit] border-b border-ink/10 px-4 py-4 sm:px-6">
        <div><h3 className="text-xl font-black">참가자 추가</h3><p className="mt-1 text-xs text-ink/70">여러 명을 한 번에 적을 수 있습니다. 신청 페이지에는 이름만 보입니다.</p></div>
        <button type="button" onClick={() => dialog.current?.close()} className={outline}>닫기</button>
      </header>
      <form
        className="space-y-3 p-4 sm:p-6"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const r = await addParticipants(projectId, rows.map(({ key: _key, ...x }) => x));
            if (r.ok) dialog.current?.close();
            else setError(r.error ?? "저장하지 못했습니다.");
          });
        }}
      >
        <div className="hidden grid-cols-[1.5rem_1fr_1.4fr_1fr_1.1fr_1.4fr_2rem] gap-1.5 px-1 text-[11px] font-bold text-mute md:grid">
          <span>#</span>
          {cols.map(([k, label]) => <span key={k}>{label}</span>)}
          <span />
        </div>
        {rows.map((r, i) => (
          <div key={r.key} className="grid grid-cols-2 gap-1.5 rounded-xl bg-sky-0 p-2 md:grid-cols-[1.5rem_1fr_1.4fr_1fr_1.1fr_1.4fr_2rem] md:items-center md:bg-transparent md:p-0">
            <span className="col-span-2 font-mono text-xs font-bold text-mute md:col-span-1">{i + 1}</span>
            {cols.map(([k, , ph]) => (
              <input key={k} value={r[k] ?? ""} onChange={(e) => set(r.key, k, e.target.value)} placeholder={ph} type={k === "email" ? "email" : "text"} maxLength={k === "name" ? 40 : k === "phone" ? 30 : 120} aria-label={`${i + 1}번 ${ph}`} className={cell.replace("mt-1 ", "")} />
            ))}
            <button type="button" onClick={() => setRows((x) => (x.length > 1 ? x.filter((y) => y.key !== r.key) : [blank()]))} aria-label={`${i + 1}번 줄 지우기`} className="grid size-8 place-items-center rounded-lg text-mute hover:bg-white hover:text-[#b33d3d]">×</button>
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setRows((x) => [...x, blank()])} className={outline}>+ 줄 추가</button>
          <button type="submit" disabled={pending} className={primary}>{pending ? "저장 중…" : "명단에 추가"}</button>
          {error && <span role="alert" className="text-xs font-semibold text-[#9a3030]">{error}</span>}
        </div>
      </form>
    </dialog>
  );
}

/** 회차 한 줄. 완료 표시는 누르는 순간 화면에 먼저 바뀌고, 저장은 뒤에서 (실패하면 원래대로) */
function SessionRow({ no, booking, kind }: { no: number; booking?: Participant["rounds"][number]; /** 그룹 회차면 "팀" 또는 "시간대 그룹" */ kind?: string }) {
  const [done, setDone] = useOptimistic(booking?.session_done ?? false);
  const status = sessionStatus(booking && { ...booking, session_done: done });
  return <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-3 first:pt-0 last:pb-0">
    <div className="min-w-0"><strong className="text-sm">{no}회차</strong>{booking?.group ? <p className="text-xs text-mute">그룹 {booking.group}{booking.date ? ` · ${dateLabel(booking.date)}${booking.hour >= 0 ? ` ${slotLabel(booking.hour).slice(0, 5)}` : "까지"}` : ""}</p> : booking && <p className="text-xs text-mute">{dateLabel(booking.date)} · {bookingTimeLabel(booking)}</p>}</div>
    <div className="flex flex-wrap items-center gap-2">
      {kind && <span className="rounded-md bg-[#efe9ff] px-2 py-1 text-xs font-bold text-[#5b3fb5]">그룹 · {kind}</span>}
      <span className={`min-w-16 rounded-lg border-[1.5px] px-2 py-1 text-center text-xs font-bold ${status.tone}`}>{booking?.status === "requested" ? "확인 대기" : status.label}</span>
      {/* 그룹 회차는 날짜가 지나면 완료로 센다 (따로 체크하지 않는다) */}
      {booking?.status === "confirmed" && !booking.group && <PendingButton
        action={async (form) => { setDone(!done); await markSession(form); }}
        fields={{ id: booking.id, done: done ? "0" : "1" }}
        className={`${outline} w-24`} pendingText="저장 중…">{done ? "완료 해제" : "완료 표시"}</PendingButton>}
      {/* 완료 버튼이 없는 줄도 같은 자리를 비워 두어 표시가 한 줄로 맞는다 */}
      {!(booking?.status === "confirmed" && !booking.group) && <span aria-hidden="true" className="hidden w-24 sm:block" />}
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

/** 메일 받을 사람 고르기: 속은 체크박스, 겉은 봉투. 고르면 프로젝트 머리처럼 홀로그램 바탕이 돈다. */
function MailToggle({ label, checked, onChange, mixed, all, className = "" }: { label: string; checked: boolean; onChange: () => void; mixed?: boolean; all?: boolean; className?: string }) {
  const on = checked || mixed;
  return (
    <label title={checked ? `${label} (선택됨)` : label} className={`group grid size-9 shrink-0 cursor-pointer place-items-center ${className || "relative"}`}>
      <input
        type="checkbox"
        aria-label={label}
        checked={checked}
        ref={(el) => {
          if (el) el.indeterminate = !!mixed;
        }}
        onChange={onChange}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className={`grid size-9 place-items-center rounded-xl border transition-[transform,background-color,border-color,color] duration-150 active:scale-90 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-planet-ink ${
          checked ? "holo border-white text-planet-ink shadow-sm" : mixed ? "border-planet-ink/30 bg-sky-0 text-planet-ink" : "border-ink/15 bg-white text-ink/35 group-hover:border-planet-ink group-hover:text-planet-ink"
        }`}
      >
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={on ? 2.1 : 1.8} strokeLinecap="round" strokeLinejoin="round">
          {all ? (
            <>
              <path d="M4 15V7a2 2 0 0 1 2-2h11" />
              <rect x="7.5" y="8" width="13.5" height="11" rx="2" />
              <path d="M7.5 10l6.75 4.5L21 10" />
            </>
          ) : checked ? (
            <>
              <path d="M11 19H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6" />
              <path d="M3 7l9 6 9-6" />
              <path d="M15 19l2 2 4-4" />
            </>
          ) : (
            <>
              <rect x="3" y="5" width="18" height="14" rx="2" />
              <path d="M3 7l9 6 9-6" />
            </>
          )}
        </svg>
      </span>
    </label>
  );
}
