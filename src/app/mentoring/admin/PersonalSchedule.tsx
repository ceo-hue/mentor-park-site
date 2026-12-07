"use client";

import { useActionState, useState, useTransition } from "react";
import { dateLabel } from "@/lib/mentoring/config";
import { PERSONAL_KINDS, personalKindOf, personalTimeLabel, type PersonalEvent, type PersonalKind } from "@/lib/mentoring/personal";
import { deletePersonalEvent, savePersonalEvent, type PersonalResult } from "./personal-actions";
import type { ProfileRecord } from "@/lib/mentoring/profileData";
import { recordMonth } from "@/lib/mentoring/records";
import { RecordButton } from "./RecordButton";

type Records = { mentoring: ProfileRecord[]; lecture: ProfileRecord[] };

const input = "min-h-10 w-full min-w-0 rounded-lg border border-ink/15 bg-white px-3 text-sm outline-none focus:border-planet-ink";
const MISSING = "개인 일정 표가 아직 없습니다. 데이터베이스에 supabase/mentor_personal_events.sql을 실행하면 쓸 수 있습니다.";

/** 한 줄: 시간 · 구분 · 이름 (장소) */
function EventLine({ e, compact }: { e: PersonalEvent; compact?: boolean }) {
  const kind = personalKindOf(e.kind);
  return (
    <span className="flex min-w-0 flex-1 items-start gap-3">
      <span className="w-[5.5rem] shrink-0 pt-0.5 font-mono text-xs font-bold tabular-nums">{personalTimeLabel(e)}</span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-1.5">
          <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${kind.tone}`}>{kind.label}</span>
          <b className="min-w-0 truncate text-sm">{e.title}</b>
        </span>
        {(e.place || (!compact && e.memo)) && (
          <span className="mt-0.5 block text-xs text-mute">
            {e.place}
            {!compact && e.memo ? <span className="mt-0.5 block whitespace-pre-line">{e.memo}</span> : null}
          </span>
        )}
      </span>
    </span>
  );
}

/** 전체 보기·프로젝트 시트의 하루: 그날 개인 일정을 짧게 보여 준다 (시간 편성 때 겹치지 않게) */
export function PersonalStrip({ events }: { events: PersonalEvent[] }) {
  if (!events.length) return null;
  return (
    <div className="border-b border-ink/10 bg-[#f4f5f8] px-4 py-2.5 sm:px-5">
      <p className="text-[11px] font-black text-[#283247]">개인 일정 {events.length}</p>
      <ul className="mt-1 grid gap-1">
        {events.map((e) => (
          <li key={e.id} className="flex"><EventLine e={e} compact /></li>
        ))}
      </ul>
    </div>
  );
}

/** 개인 일정 시트 · 날짜를 고르기 전: 다가오는 일정 */
export function PersonalUpcoming({ events, today, missing, onPick }: { events: PersonalEvent[]; today: string; missing: boolean; onPick: (date: string) => void }) {
  if (missing) return <p className="px-4 py-5 text-sm text-mute sm:px-5">{MISSING}</p>;
  const upcoming = events.filter((e) => e.date >= today);
  return (
    <div className="space-y-3 bg-white/55 p-4 sm:p-5">
      <p className="text-xs leading-relaxed text-mute">달력에서 날짜를 고르면 강의·중요한 일정을 넣을 수 있습니다. 멘토만 보고, 고객 예약 화면에는 보이지 않습니다.</p>
      <div>
        <h4 className="text-xs font-black text-mute">다가오는 개인 일정</h4>
        {upcoming.length === 0 ? (
          <p className="mt-1.5 text-sm text-mute">아직 적어 둔 일정이 없습니다.</p>
        ) : (
          <ul className="mt-1.5 divide-y divide-ink/10 rounded-xl border border-ink/10 bg-white">
            {upcoming.slice(0, 12).map((e) => (
              <li key={e.id}>
                <button type="button" onClick={() => onPick(e.date)} className="flex w-full items-start gap-2.5 px-3 py-2 text-left hover:bg-sky-0">
                  <span className="w-24 shrink-0 pt-0.5 text-xs font-bold tabular-nums">{dateLabel(e.date)}</span>
                  <EventLine e={e} compact />
                  <span aria-hidden="true" className="shrink-0 text-mute">›</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {upcoming.length > 12 && <p className="mt-1.5 text-xs text-mute">외 {upcoming.length - 12}건은 달력에서 날짜를 눌러 확인하세요.</p>}
      </div>
    </div>
  );
}

/** 개인 일정 시트 · 하루: 그날 일정 목록과 넣기·고치기·지우기 */
export function PersonalDay({ mentor, date, events, missing, records }: { mentor: string; date: string; events: PersonalEvent[]; missing: boolean; records: Records }) {
  // 고치는 중인 일정 id ('new' = 새로 넣기)
  const [editing, setEditing] = useState<string | null>(events.length ? null : "new");
  const [removing, startRemoving] = useTransition();
  const [removeError, setRemoveError] = useState("");
  if (missing) return <p className="px-4 py-5 text-sm text-mute sm:px-5">{MISSING}</p>;
  const remove = (e: PersonalEvent) => {
    if (!window.confirm(`'${e.title}' 일정을 지울까요?`)) return;
    setRemoveError("");
    const form = new FormData();
    form.set("mentor", mentor);
    form.set("id", e.id);
    startRemoving(async () => {
      const r = await deletePersonalEvent(form);
      if (r.error) setRemoveError(r.error);
      else if (editing === e.id) setEditing(null);
    });
  };
  return (
    <div className="bg-white/55 p-3.5 sm:p-4">
      {events.length > 0 && (
        <ul className="divide-y divide-ink/10 rounded-xl border border-ink/10 bg-white">
          {events.map((e) =>
            editing === e.id ? (
              <li key={e.id} className="p-3">
                <PersonalForm mentor={mentor} date={date} event={e} onDone={() => setEditing(null)} />
              </li>
            ) : (
              <li key={e.id} className="px-3 py-2.5">
                <div className="flex items-start gap-2">
                  <EventLine e={e} />
                  <span className="flex shrink-0 gap-1">
                    <button type="button" onClick={() => setEditing(e.id)} className="min-h-9 rounded-lg border border-ink/15 bg-white px-2.5 text-xs font-bold text-planet-ink hover:border-planet-ink">고치기</button>
                    <button type="button" disabled={removing} onClick={() => remove(e)} className="min-h-9 rounded-lg px-2 text-xs font-bold text-mute hover:text-[#b33d3d] disabled:opacity-50">지우기</button>
                  </span>
                </div>
                {/* 강의·외부 멘토링은 프로필 활동 이력에 올릴 수 있다 */}
                <div className="mt-1.5 sm:pl-[6.25rem]">
                  <RecordButton
                    mentor={mentor}
                    kind={e.kind === "lecture" ? "lecture" : "mentoring"}
                    chooseKind
                    records={records}
                    draft={{ date: recordMonth(e.date), org: "", program: e.title, role: e.kind === "lecture" ? "강사" : "멘토" }}
                  />
                </div>
              </li>
            ),
          )}
        </ul>
      )}
      {removeError && <p role="alert" className="mt-2 text-xs font-semibold text-[#9a3030]">{removeError}</p>}
      {editing === "new" ? (
        <div className={`${events.length ? "mt-3" : ""} rounded-xl border border-dashed border-ink/20 bg-white p-3`}>
          <PersonalForm key={date} mentor={mentor} date={date} onDone={() => setEditing(null)} onCancel={events.length ? () => setEditing(null) : undefined} />
        </div>
      ) : (
        <button type="button" onClick={() => setEditing("new")} className="mt-3 inline-flex min-h-10 items-center rounded-lg bg-[#283247] px-3.5 text-xs font-bold text-white hover:bg-ink">+ {dateLabel(date)} 일정 넣기</button>
      )}
    </div>
  );
}

/** 넣기·고치기 양식. 저장하면 닫힌다 */
function PersonalForm({ mentor, date, event, onDone, onCancel }: { mentor: string; date: string; event?: PersonalEvent; onDone: () => void; onCancel?: () => void }) {
  const [kind, setKind] = useState<PersonalKind>(event?.kind ?? "lecture");
  const [allDay, setAllDay] = useState(event ? !event.start_time : false);
  const [state, action, pending] = useActionState(async (prev: PersonalResult, form: FormData) => {
    const r = await savePersonalEvent(prev, form);
    if (r.ok) onDone();
    return r;
  }, {});
  return (
    <form action={action} className="grid gap-2.5">
      <input type="hidden" name="mentor" value={mentor} />
      <input type="hidden" name="date" value={date} />
      {event && <input type="hidden" name="id" value={event.id} />}
      <input type="hidden" name="kind" value={kind} />
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="구분">
        {PERSONAL_KINDS.map((k) => (
          <button key={k.kind} type="button" onClick={() => setKind(k.kind)} aria-pressed={kind === k.kind} className={`min-h-9 rounded-full px-3 text-xs font-bold ${kind === k.kind ? "bg-ink text-white" : "border border-ink/15 bg-white text-mute hover:text-ink"}`}>{k.label}</button>
        ))}
      </div>
      <label className="text-xs font-bold">일정 이름 *
        <input name="title" required maxLength={80} defaultValue={event?.title} placeholder="예: ○○대학교 창업 특강" className={`mt-1 ${input}`} />
      </label>
      {/* 휴대폰: 시작·끝 두 칸 한 줄, 하루 종일은 아래 줄 */}
      <div className="grid grid-cols-2 items-end gap-2 sm:flex sm:flex-wrap">
        <label className="min-w-0 text-xs font-bold">시작
          <input name="start_time" type="time" step={600} required={!allDay} disabled={allDay} defaultValue={event?.start_time || "10:00"} className={`mt-1 block ${input} sm:w-32 disabled:bg-sky-1 disabled:text-mute`} />
        </label>
        <label className="min-w-0 text-xs font-bold">끝
          <input name="end_time" type="time" step={600} disabled={allDay} defaultValue={event?.end_time} className={`mt-1 block ${input} sm:w-32 disabled:bg-sky-1 disabled:text-mute`} />
        </label>
        <label className="col-span-2 flex min-h-10 items-center gap-2 text-xs font-bold">
          <input type="checkbox" name="all_day" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} className="size-4 accent-planet-ink" />
          하루 종일
        </label>
      </div>
      <label className="text-xs font-bold">장소
        <input name="place" maxLength={120} defaultValue={event?.place} placeholder="예: 서울 관악구 ○○센터 3층" className={`mt-1 ${input}`} />
      </label>
      <label className="text-xs font-bold">메모
        <textarea name="memo" maxLength={500} rows={2} defaultValue={event?.memo} placeholder="준비물, 담당자 연락처 등" className={`mt-1 ${input} py-2`} />
      </label>
      {state.error && <p role="alert" className="text-xs font-semibold text-[#9a3030]">{state.error}</p>}
      <div className="flex flex-wrap gap-1.5">
        <button type="submit" disabled={pending} className="min-h-10 flex-1 rounded-lg bg-[#283247] px-4 text-xs font-bold text-white hover:bg-ink disabled:opacity-50 sm:flex-none">{pending ? "저장 중…" : event ? "고친 내용 저장" : "일정 저장"}</button>
        {(event || onCancel) && <button type="button" onClick={onCancel ?? onDone} className="min-h-10 rounded-lg border border-ink/15 bg-white px-3 text-xs font-bold text-mute hover:text-ink">취소</button>}
      </div>
    </form>
  );
}
