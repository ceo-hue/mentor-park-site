"use client";

import { useActionState, useState, useTransition } from "react";
import { dateLabel } from "@/lib/mentoring/config";
import { PERSONAL_KINDS, kindsOf, kstNowHm, personalEnded, personalKindOf, personalTimeLabel, type PersonalEvent, type PersonalKind } from "@/lib/mentoring/personal";
import { deletePersonalEvent, savePersonalEvent, type PersonalResult } from "./personal-actions";
import type { ProfileRecord } from "@/lib/mentoring/profileData";
import { inRecords, recordMonth, type RecordDraft, type RecordKind } from "@/lib/mentoring/records";
import { RecordButton } from "./RecordButton";

type Records = { mentoring: ProfileRecord[]; lecture: ProfileRecord[] };

/** 이력에 올릴 때: 강의·멘토링 구분을 그대로 이력 종류로 (둘 다 아니면 강의로 시작) */
const recordKindsOf = (e: PersonalEvent): RecordKind[] => {
  const k = kindsOf(e).filter((x): x is RecordKind => x === "lecture" || x === "mentoring");
  return k.length ? k : ["lecture"];
};
const recordDraftOf = (e: PersonalEvent): RecordDraft => {
  const k = kindsOf(e);
  const role = [k.includes("lecture") && "강사", k.includes("mentoring") && "멘토"].filter(Boolean).join("·") || "강사";
  return { date: recordMonth(e.date), org: "", program: e.title, role };
};
/** 강의·멘토링 일정인데 아직 프로필 이력에 없는지 */
const waitingRecord = (e: PersonalEvent, records: Records) => {
  const k = kindsOf(e).filter((x): x is RecordKind => x === "lecture" || x === "mentoring");
  return k.length > 0 && !k.every((x) => inRecords(records[x], recordDraftOf(e)));
};

const input = "min-h-10 w-full min-w-0 rounded-lg border border-ink/15 bg-white px-3 text-sm outline-none focus:border-planet-ink";
const MISSING = "개인 일정 표가 아직 없습니다. 데이터베이스에 supabase/mentor_personal_events.sql을 실행하면 쓸 수 있습니다.";

/** 한 줄: 시간 · 구분 · 이름 (장소) */
function EventLine({ e, compact }: { e: PersonalEvent; compact?: boolean }) {
  const kinds = kindsOf(e).map(personalKindOf);
  return (
    <span className="flex min-w-0 flex-1 items-start gap-3">
      <span className="w-[5.5rem] shrink-0 pt-0.5 font-mono text-xs font-bold tabular-nums">{personalTimeLabel(e)}</span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-1.5">
          {kinds.map((kind) => <span key={kind.kind} className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${kind.tone}`}>{kind.label}</span>)}
          <b className="min-w-0 max-w-full truncate text-sm">{e.title}</b>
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
export function PersonalUpcoming({ events, today, missing, records, onPick }: { events: PersonalEvent[]; today: string; missing: boolean; records: Records; onPick: (date: string) => void }) {
  const [nowHm] = useState(kstNowHm);
  if (missing) return <p className="px-4 py-5 text-sm text-mute sm:px-5">{MISSING}</p>;
  const upcoming = events.filter((e) => e.date >= today && !personalEnded(e, today, nowHm));
  // 끝났는데 아직 프로필 이력에 올리지 않은 강의·멘토링 (최근 것부터)
  const waiting = events.filter((e) => personalEnded(e, today, nowHm) && waitingRecord(e, records)).reverse();
  return (
    <div className="space-y-3 bg-white/55 p-4 sm:p-5">
      <p className="text-xs leading-relaxed text-mute">달력에서 날짜를 고르면 강의·멘토링·중요한 일정을 넣을 수 있습니다. 멘토만 보고, 고객 예약 화면에는 보이지 않습니다.</p>
      {waiting.length > 0 && (
        <div className="rounded-xl border border-planet-ink/25 bg-sky-0 p-3">
          <h4 className="text-xs font-black text-planet-ink">이력에 올릴 끝난 일정 {waiting.length}</h4>
          <p className="mt-0.5 text-[11px] text-mute">누르면 그 날짜가 열리고, 일정 아래 &lsquo;이력에 올리기&rsquo;로 프로필에 올릴 수 있습니다.</p>
          <ul className="mt-2 divide-y divide-ink/10 rounded-lg border border-ink/10 bg-white">
            {waiting.slice(0, 8).map((e) => (
              <li key={e.id}>
                <button type="button" onClick={() => onPick(e.date)} className="flex w-full flex-wrap items-start gap-x-2.5 gap-y-0.5 px-3 py-2 text-left hover:bg-sky-0 sm:flex-nowrap">
                  <span className="w-full shrink-0 pt-0.5 text-xs font-bold tabular-nums sm:w-24">{dateLabel(e.date)}</span>
                  <EventLine e={e} compact />
                  <span aria-hidden="true" className="shrink-0 text-mute">›</span>
                </button>
              </li>
            ))}
          </ul>
          {waiting.length > 8 && <p className="mt-1.5 text-xs text-mute">외 {waiting.length - 8}건</p>}
        </div>
      )}
      <div>
        <h4 className="text-xs font-black text-mute">다가오는 개인 일정</h4>
        {upcoming.length === 0 ? (
          <p className="mt-1.5 text-sm text-mute">아직 적어 둔 일정이 없습니다.</p>
        ) : (
          <ul className="mt-1.5 divide-y divide-ink/10 rounded-xl border border-ink/10 bg-white">
            {upcoming.slice(0, 12).map((e) => (
              <li key={e.id}>
                <button type="button" onClick={() => onPick(e.date)} className="flex w-full flex-wrap items-start gap-x-2.5 gap-y-0.5 px-3 py-2 text-left hover:bg-sky-0 sm:flex-nowrap">
                  <span className="w-full shrink-0 pt-0.5 text-xs font-bold tabular-nums sm:w-24">{dateLabel(e.date)}</span>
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
export function PersonalDay({ mentor, date, today, events, missing, records }: { mentor: string; date: string; today: string; events: PersonalEvent[]; missing: boolean; records: Records }) {
  const [nowHm] = useState(kstNowHm);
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
                {/* 끝난 일정은 프로필 활동 이력(강의·기관 멘토링)에 올릴 수 있다 */}
                {personalEnded(e, today, nowHm) ? (
                  <div className="mt-1.5 sm:pl-[6.25rem]">
                    <RecordButton mentor={mentor} kinds={recordKindsOf(e)} chooseKind records={records} draft={recordDraftOf(e)} />
                  </div>
                ) : waitingRecord(e, records) ? (
                  <p className="mt-1 text-[11px] text-mute sm:pl-[6.25rem]">일정이 끝나면 여기서 프로필 이력에 올릴 수 있습니다.</p>
                ) : null}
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
  // 구분은 여러 개 (예: 강의 + 멘토링)
  const [kinds, setKinds] = useState<PersonalKind[]>(event ? kindsOf(event) : ["lecture"]);
  const toggle = (k: PersonalKind) => setKinds((list) => (list.includes(k) ? list.filter((x) => x !== k) : [...list, k]));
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
      {kinds.map((k) => <input key={k} type="hidden" name="kinds" value={k} />)}
      <div>
        <p className="text-xs font-bold">구분 <span className="font-normal text-mute">· 여러 개 고를 수 있습니다</span></p>
        <div className="mt-1 flex flex-wrap items-center gap-1.5" role="group" aria-label="구분 (여러 개 고를 수 있습니다)">
          {PERSONAL_KINDS.map((k) => {
            const on = kinds.includes(k.kind);
            return (
              <button key={k.kind} type="button" onClick={() => toggle(k.kind)} aria-pressed={on} className={`inline-flex min-h-9 items-center gap-1 rounded-full px-3 text-xs font-bold ${on ? "bg-ink text-white" : "border border-ink/15 bg-white text-mute hover:text-ink"}`}>
                <span aria-hidden="true">{on ? "✓" : "+"}</span>{k.label}
              </button>
            );
          })}
        </div>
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
        <button type="submit" disabled={pending || !kinds.length} className="min-h-10 flex-1 rounded-lg bg-[#283247] px-4 text-xs font-bold text-white hover:bg-ink disabled:opacity-50 sm:flex-none">{pending ? "저장 중…" : event ? "고친 내용 저장" : "일정 저장"}</button>
        {(event || onCancel) && <button type="button" onClick={onCancel ?? onDone} className="min-h-10 rounded-lg border border-ink/15 bg-white px-3 text-xs font-bold text-mute hover:text-ink">취소</button>}
      </div>
    </form>
  );
}
