import { STATUS_LABEL, dateLabel, slotLabel, type Booking, type MeetingDefaults, type Project, type Proposal } from "@/lib/mentoring/config";
import { projectTone } from "@/lib/mentoring/palette";
import { acceptProposal, confirmBooking, declineBooking, declineProposal, markFinalNotified } from "../actions";
import { MeetingModeBadge } from "../MeetingModeBadge";
import { CancelButton, NotifyButton } from "./NotifyButton";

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

/** 신청 대기면 확정·거절, 다가오는 확정 예약이면 최종 안내·취소. 그 밖에는 기록만 보여 준다 */
export function BookingCard({ b, defaults, project, today }: { b: Booking; defaults: MeetingDefaults; project?: Project; today: string }) {
  const actionable = b.status === "requested";
  const cancellable = b.status === "confirmed" && b.date >= today;
  return (
    <div className="motion-surface p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-mono text-xs text-planet-ink">{dateLabel(b.date)} · {slotLabel(b.hour)}</p>
            <MeetingModeBadge mode={b.meeting_mode} />
            <ProjectChip project={project} session={b.session_no} />
          </div>
          <p className="mt-0.5 text-lg font-black">
            {b.org} <span className="text-sm font-bold text-mute">{b.name}</span>
          </p>
          <p className="break-all text-xs text-mute">
            {b.phone} · {b.email}
          </p>
          <p className="mt-0.5 text-[11px] text-mute">신청 {stamp(b.created_at)}</p>
        </div>
        <span className="shrink-0 rounded-full bg-sky-1 px-2.5 py-0.5 text-[11px] font-bold text-planet-ink">{STATUS_LABEL[b.status]}</span>
      </div>
      {cancellable && (
        <form action={markFinalNotified} className={`mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-semibold ${b.final_notified_at ? "bg-[#e7f6ee] text-[#1d6a45]" : "bg-[#fff5e4] text-[#865510]"}`}>
          <input type="hidden" name="id" value={b.id} />
          <input type="hidden" name="done" value={b.final_notified_at ? "0" : "1"} />
          <span>{b.final_notified_at ? `✓ 최종 안내 완료 · ${stamp(b.final_notified_at)}` : "● 최종 안내 전 · 아직 일정 최종 확인 메일을 보내지 않았습니다"}</span>
          <button type="submit" className="rounded-full border border-current/30 bg-white/70 px-2.5 py-1 text-[11px] font-bold hover:bg-white">
            {b.final_notified_at ? "안내 전으로 되돌리기" : "메일 없이 완료 표시"}
          </button>
        </form>
      )}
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
          <div className="flex gap-2">
            {actionable && (
              <>
                <button formAction={confirmBooking} className="flex-1 rounded-full bg-ink py-2 text-sm font-bold text-white hover:bg-planet-ink">
                  확정
                </button>
                <button formAction={declineBooking} formNoValidate className="flex-1 rounded-full border border-ink/15 bg-white py-2 text-sm font-bold text-mute hover:text-ink">
                  거절 (다른 시간 요청)
                </button>
              </>
            )}
            {cancellable && (
              <>
                <NotifyButton name={b.name} />
                <CancelButton name={b.name} />
              </>
            )}
          </div>
        </form>
      )}
    </div>
  );
}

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
          <input name="place" required={b.meeting_mode === "in_person"} maxLength={300} defaultValue={b.meeting_place || (b.meeting_mode === "in_person" ? defaults.place : "")} placeholder="예: 서울 강남구 테헤란로 ○○ 3층 회의실" className={DETAIL_INPUT} />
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
                  <input type="radio" name="choice" value={i} required disabled={!usable[i]} className="size-4 accent-[#7454f0]" />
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
