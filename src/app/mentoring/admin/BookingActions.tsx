"use client";

import { Saturn } from "@/components/ui/toggles/Marks";
import { useActionState, useState } from "react";
import { useOnChange } from "../useOnChange";
import { MAIL_LOG_LABEL, STATUS_LABEL, dateLabel, meetingPlaces, pickMeetingPlace, slotLabel, type Booking, type MailLogEntry, type MeetingDefaults, type Project, type Proposal } from "@/lib/mentoring/config";
import { projectTone } from "@/lib/mentoring/palette";
import { acceptProposal, confirmBooking, declineBooking, declineProposal, markFinalNotifiedDone, markFinalNotifiedUndo, sendExtraMail, type NotifyState } from "../booking-actions";
import { MeetingModeBadge } from "../MeetingModeBadge";
import { CancelButton, NotifyButton } from "./NotifyButton";
import { SendTiming, scheduleLabel, sendButtonLabel } from "./SendTiming";

/** 일정 탭에서 예약·역제안을 바로 처리하는 카드 (달력 오른쪽 패널에 열린다) */

export function ProjectChip({ project, session }: { project?: Project; session?: number | null }) {
  if (!project) return null;
  const tone = projectTone(project.color);
  return (
    <span className={`inline-flex items-center gap-1 rounded-full ${tone.soft} ${tone.text} px-2 py-0.5 text-[11px] font-bold`}>
      <span aria-hidden="true" className={`size-2 rounded-full ${tone.solid}`} />
      {project.name}
      {session ? ` · ${session}/${project.sessions}회차` : ""}
    </span>
  );
}

const stampFormat = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
export const stamp = (iso: string) => stampFormat.format(new Date(iso));

/** 신청 대기면 확정·거절, 다가오는 확정 예약이면 최종 안내·추가 안내·취소. 그 밖에는 기록만 보여 준다. 맨 아래에 보낸 메일 기록 */
export function BookingCard({ b, defaults, project, today }: { b: Booking; defaults: MeetingDefaults; project?: Project; today: string }) {
  const actionable = b.status === "requested";
  const cancellable = b.status === "confirmed" && b.date >= today;
  const [extraOpen, setExtraOpen] = useState(false);
  const [extra, sendExtra, sendingExtra] = useActionState<NotifyState, FormData>(sendExtraMail, {});
  // 보내고 나면 폼을 닫아 같은 메일을 두 번 보내지 않게 한다
  useOnChange(extra, (r) => { if (r.ok) setExtraOpen(false); });
  return (
    <div className="motion-surface p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <ProjectChip project={project} session={b.session_no} />
          <p className="mt-0.5 text-lg font-black">
            {b.org} <span className="text-sm font-bold text-mute">{b.name}</span>
          </p>
          <p className="break-all text-xs text-mute">
            {b.phone} · {b.email}
          </p>
          <p className="mt-0.5 text-[11px] text-mute">신청 {stamp(b.created_at)}</p>
        </div>
        {/* 진행 방식과 예약 상태를 나란히 */}
        <div className="flex shrink-0 items-center gap-1.5">
          <MeetingModeBadge mode={b.meeting_mode} />
          <span className="rounded-full bg-sky-1 px-2.5 py-0.5 text-[11px] font-bold text-planet-ink">{STATUS_LABEL[b.status]}</span>
        </div>
      </div>
      {b.message && <p className="mt-3 whitespace-pre-wrap rounded-xl bg-sky-0 p-3 text-sm">{b.message}</p>}
      {(actionable || cancellable) && (
        // key: 처리 후 상태가 바뀌면 입력칸을 새 값으로 다시 채운다
        <form key={`${b.id}-${b.status}`} className="mt-3 space-y-2">
          <input type="hidden" name="id" value={b.id} />
          <MeetingDetailFields b={b} defaults={defaults} />
          <textarea
            name="note"
            rows={2}
            defaultValue={b.mentor_note}
            placeholder="멘티에게 보낼 메모 (준비물, 주차 안내 등 · 선택)"
            className="w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:border-planet-ink"
          />
          {actionable && (
            <div className="flex gap-2">
              <button formAction={confirmBooking} className="flex-1 rounded-full bg-planet-ink py-2 text-sm font-bold text-white hover:brightness-110">
                확정
              </button>
              <button formAction={declineBooking} formNoValidate className="flex-1 rounded-full border border-ink/15 bg-white py-2 text-sm font-bold text-mute hover:text-ink">
                거절 (다른 시간 요청)
              </button>
            </div>
          )}
          {cancellable && (
            // 세 버튼을 한 줄에: 일정 확정 메일(아래에 안내 상태) · 추가 안내 메일 · 예약 취소
            <div className="flex flex-wrap items-start gap-1.5 sm:gap-2">
              <NotifyButton name={b.name}>
                <FinalNoticeStatus b={b} />
              </NotifyButton>
              <button
                type="button"
                onClick={() => setExtraOpen((x) => !x)}
                aria-expanded={extraOpen}
                aria-controls={`extra-mail-${b.id}`}
                className={`order-1 inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-2 text-sm font-bold sm:px-4 ${extraOpen ? "border-planet-ink bg-sky-1 text-planet-ink" : "border-ink/15 bg-white text-mute hover:text-ink"}`}
              >
                추가 안내 메일 <Saturn size={18} />
              </button>
              <CancelButton name={b.name} />
            </div>
          )}
        </form>
      )}
      {cancellable && extraOpen && <ExtraMailForm b={b} action={sendExtra} pending={sendingExtra} state={extra} />}
      {cancellable && !extraOpen && extra.message && <p role="status" className="mt-2 text-xs font-semibold text-[#1d6a45]">✓ {extra.message}</p>}
      <MailHistory log={b.mail_log ?? []} />
    </div>
  );
}

/** 일정 최종 확인 버튼 바로 아래: 안내를 보냈는지, 메일 없이 완료로 표시하거나 되돌리기 */
function FinalNoticeStatus({ b }: { b: Booking }) {
  const done = Boolean(b.final_notified_at);
  return (
    <div className={`flex flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-xl px-3 py-2 text-xs font-semibold ${done ? "bg-[#e7f6ee] text-[#1d6a45]" : "bg-[#fff5e4] text-[#865510]"}`}>
      <span>{done ? `✓ 최종 안내 완료 · ${stamp(b.final_notified_at!)}` : "● 최종 안내 전 · 아직 일정 최종 확인 메일을 보내지 않았습니다"}</span>
      <button formAction={done ? markFinalNotifiedUndo : markFinalNotifiedDone} formNoValidate className="rounded-full border border-current/30 bg-white/70 px-2.5 py-1 text-[11px] font-bold hover:bg-white">
        {done ? "안내 전으로 되돌리기" : "메일 없이 완료 표시"}
      </button>
    </div>
  );
}

const FIELD = "mt-1 w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:border-planet-ink";

/** 추가 안내 메일: 제목과 내용을 적어 멘티에게 보낸다. 메일에는 예약 일정 카드가 함께 들어간다 */
function ExtraMailForm({ b, action, pending, state }: { b: Booking; action: (form: FormData) => void; pending: boolean; state: NotifyState }) {
  // 보내기에 실패해도 적은 글이 지워지지 않게 직접 들고 있는다 (React는 폼 처리 뒤 입력칸을 비운다)
  const [subject, setSubject] = useState(`[온에어플래닛 멘토링] ${dateLabel(b.date)} 멘토링 추가 안내`);
  const [message, setMessage] = useState(`${b.name} 대표님, 안녕하세요.\n\n`);
  const [sendAt, setSendAt] = useState("");
  return (
    <form id={`extra-mail-${b.id}`} action={action} className="mt-3 space-y-2 rounded-xl border border-planet/25 bg-sky-0 p-3">
      <input type="hidden" name="id" value={b.id} />
      <p className="text-xs font-bold text-planet-ink">추가 안내 메일 <span className="font-semibold text-mute">· {b.email} · 예약 일정 카드가 함께 들어갑니다</span></p>
      <label className="block text-xs font-bold">
        제목
        <input name="subject" required maxLength={150} value={subject} onChange={(e) => setSubject(e.target.value)} className={FIELD} />
      </label>
      <label className="block text-xs font-bold">
        내용
        <textarea name="message" required maxLength={4000} rows={6} value={message} onChange={(e) => setMessage(e.target.value)} className={FIELD} />
      </label>
      <SendTiming name="send_at" value={sendAt} onChange={setSendAt} disabled={pending} />
      <button
        disabled={pending}
        onClick={(e) => {
          if (!window.confirm(sendAt ? `${b.name} 대표님께 ${scheduleLabel(sendAt)}에 추가 안내 메일을 보내도록 예약할까요?` : `${b.name} 대표님(${b.email})께 추가 안내 메일을 보낼까요?`)) e.preventDefault();
        }}
        className="w-full rounded-full bg-planet-ink py-2 text-sm font-bold text-white hover:brightness-110 disabled:opacity-60"
      >
        {pending ? (sendAt ? "예약하는 중…" : "보내는 중…") : sendButtonLabel(sendAt, "추가 안내 메일 보내기")}
      </button>
      {state.error && <p role="alert" className="text-xs font-semibold text-[#9a3030]">{state.error}</p>}
    </form>
  );
}

/** 이 예약으로 멘티에게 보낸 메일 (최근 것부터). 내용이 있으면 펼쳐 볼 수 있다 */
function MailHistory({ log }: { log: MailLogEntry[] }) {
  const items = [...log].sort((x, y) => y.at.localeCompare(x.at));
  return (
    <div className="mt-3 border-t border-ink/10 pt-3">
      <p className="text-xs font-black text-mute">보낸 메일 {items.length > 0 && <span className="tabular-nums">{items.length}</span>}</p>
      {items.length === 0 ? (
        <p className="mt-1 text-xs text-mute">기록된 메일이 없습니다. 메일 기록은 이 기능을 추가한 뒤 보낸 메일부터 남습니다.</p>
      ) : (
        <ol className="mt-1.5 grid min-w-0 grid-cols-1 gap-1">
          {items.map((m, i) => {
            const head = (
              <>
                <span className="w-20 shrink-0 tabular-nums text-mute">{stamp(m.at)}</span>
                <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${MAIL_TONE[m.kind]}`}>{MAIL_LOG_LABEL[m.kind]}</span>
                <span className="min-w-0 flex-1 truncate text-mute" title={m.subject}>{m.subject}</span>
                {m.sms && <span className="shrink-0 rounded-full bg-sky-1 px-1.5 py-0.5 text-[10px] font-bold text-planet-ink" title="같은 안내를 문자로도 보냈습니다">+문자</span>}
              </>
            );
            return (
              <li key={`${m.at}-${i}`} className="min-w-0 rounded-lg bg-white/80 px-2 py-1.5 text-xs">
                {m.note ? (
                  <details>
                    <summary className="flex cursor-pointer list-none items-center gap-2">{head}<Saturn size={18} /></summary>
                    <p className="mt-1.5 whitespace-pre-wrap rounded-md bg-sky-0 p-2 text-[13px] text-ink">{m.note}</p>
                  </details>
                ) : (
                  <div className="flex items-center gap-2">{head}</div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
const MAIL_TONE: Record<MailLogEntry["kind"], string> = {
  received: "bg-sky-1 text-planet-ink",
  confirmed: "bg-[#edf8f1] text-[#1d6a45]",
  updated: "bg-[#edf8f1] text-[#1d6a45]",
  extra: "bg-[#f0e8ff] text-[#4f30b8]",
  declined: "bg-[#fff5e4] text-[#865510]",
  cancelled: "bg-[#fdecec] text-[#b33d3d]",
  group: "bg-[#edf8f1] text-[#1d6a45]",
  group_changed: "bg-[#fff5e4] text-[#865510]",
  reminder: "bg-sky-1 text-planet-ink",
};

const DETAIL_INPUT = "mt-1 w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:border-planet-ink";

/** 대면이면 장소, 비대면이면 접속 링크. 방식 협의면 둘 다 선택 입력 */
function MeetingDetailFields({ b, defaults }: { b: Booking; defaults: MeetingDefaults }) {
  const place = b.meeting_mode !== "remote";
  const link = b.meeting_mode !== "in_person";
  const required = b.meeting_mode !== null;
  return (
    <div className="grid gap-2 rounded-xl border border-planet/25 bg-sky-0 p-3">
      <p className="text-xs font-bold text-planet-ink">
        이 예약의 진행 정보 {required ? <span className="font-semibold text-mute">· 확정하려면 필수</span> : <span className="font-semibold text-mute">· 방식 협의 (선택)</span>}
      </p>
      {place && (
        <label className="block text-xs font-bold">
          대면 장소
          <input name="place" list={`places-${b.id}`} required={b.meeting_mode === "in_person"} maxLength={300} defaultValue={b.meeting_place || (b.meeting_mode === "in_person" ? pickMeetingPlace(defaults.place, null) : "")} placeholder="예: 서울 강남구 테헤란로 ○○ 3층 회의실" className={DETAIL_INPUT} />
          {/* 등록한 장소들 중에서 고를 수 있게 */}
          <datalist id={`places-${b.id}`}>
            {meetingPlaces(defaults.place).map((x) => <option key={x} value={x} />)}
          </datalist>
        </label>
      )}
      {link && (
        <label className="block text-xs font-bold">
          비대면 접속 링크
          <input name="link" type="url" required={b.meeting_mode === "remote"} maxLength={500} defaultValue={b.meeting_link || (b.meeting_mode === "remote" ? defaults.link : "")} placeholder="https://zoom.us/j/… 또는 https://meet.google.com/…" className={DETAIL_INPUT} />
        </label>
      )}
    </div>
  );
}

/** 역제안 카드: 후보 중 하나를 골라 확정하거나 거절 */
export function ProposalCard({ x, busyTimes, today, project }: { x: Proposal; busyTimes: Set<string>; today: string; project?: Project }) {
  const usable = x.options.map((o) => o.date >= today && !busyTimes.has(`${o.date}-${o.hour}`));
  return (
    <div className="motion-surface border-t-4 border-t-[#7454f0] p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[#f0e8ff] px-2 py-0.5 text-[11px] font-bold text-[#4f30b8]">역제안</span>
            <MeetingModeBadge mode={x.meeting_mode} />
            <ProjectChip project={project} />
          </div>
          <p className="mt-1 text-lg font-black">
            {x.org} <span className="text-sm font-bold text-mute">{x.name}</span>
          </p>
          <p className="break-all text-xs text-mute">
            {x.phone} · {x.email}
          </p>
        </div>
      </div>
      {x.message && <p className="mt-3 whitespace-pre-wrap rounded-xl bg-sky-0 p-3 text-sm">{x.message}</p>}
      {x.status === "requested" ? (
        <form className="mt-3 space-y-2">
          <input type="hidden" name="id" value={x.id} />
          <fieldset>
            <legend className="text-xs font-bold text-mute">제안된 시간 (하나를 고르세요)</legend>
            <div className="mt-1.5 grid gap-1.5">
              {x.options.map((o, i) => (
                <label
                  key={`${o.date}-${o.hour}`}
                  className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-sm ${usable[i] ? "cursor-pointer border-ink/10 bg-white has-[:checked]:border-[#7454f0] has-[:checked]:bg-[#f0e8ff]" : "border-ink/5 bg-sky-0 text-mute line-through"}`}
                >
                  <input type="radio" name="choice" value={i} required disabled={!usable[i]} className="size-4 [--check:#7454f0]" />
                  <span className="font-mono text-xs font-semibold text-[#4f30b8]">{i + 1}안</span>
                  <b>{dateLabel(o.date)}</b> {slotLabel(o.hour)}
                  {!usable[i] && <span className="ml-auto text-[11px] font-bold no-underline">이미 예약됨</span>}
                </label>
              ))}
            </div>
          </fieldset>
          <textarea name="note" rows={2} placeholder="멘티에게 보낼 메모 (선택)" className="w-full rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm outline-none focus:border-planet-ink" />
          <div className="flex gap-2">
            <button formAction={acceptProposal} disabled={!usable.some(Boolean)} className="flex-1 rounded-full bg-[#7454f0] py-2 text-sm font-bold text-white hover:bg-[#5b3fd0] disabled:opacity-50">
              고른 시간으로 확정
            </button>
            <button formAction={declineProposal} formNoValidate className="flex-1 rounded-full border border-ink/15 bg-white py-2 text-sm font-bold text-mute hover:text-ink">
              거절 (다시 제안 요청)
            </button>
          </div>
        </form>
      ) : (
        <p className="mt-3 rounded-xl bg-sky-0 px-3 py-2 text-sm font-semibold text-mute">{x.status === "accepted" ? "✓ 고른 시간으로 확정했습니다. 달력에서 예약을 확인하세요." : "거절했습니다. 멘티에게 다시 제안해 달라고 안내했습니다."}</p>
      )}
    </div>
  );
}
