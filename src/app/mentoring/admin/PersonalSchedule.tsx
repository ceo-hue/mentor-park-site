"use client";

import { Constellation } from "@/components/ui/toggles/Constellation";
import fx from "@/components/ui/toggles/toggles.module.css";
import { useActionState, useState, useTransition } from "react";
import { SLOT_HOURS, dateLabel, slotLabel } from "@/lib/mentoring/config";
import { PERSONAL_KINDS, TIME as TIME_RE, kindsOf, kstNowHm, personalEnded, personalKindOf, personalTimeLabel, type PersonalEvent, type PersonalKind } from "@/lib/mentoring/personal";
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

/** 전체 보기·멘토링 시트의 하루: 그날 개인 일정을 짧게 보여 준다 (시간 편성 때 겹치지 않게) */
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
export function PersonalUpcoming({ events, today, missing, records, onPick }: { events: PersonalEvent[]; today: string; missing: boolean; records: Records; onPick: (event: PersonalEvent) => void }) {
  const [nowHm] = useState(kstNowHm);
  if (missing) return <p className="px-4 py-5 text-sm text-mute sm:px-5">{MISSING}</p>;
  const upcoming = events.filter((e) => e.date >= today && !personalEnded(e, today, nowHm));
  // 끝났는데 아직 프로필 이력에 올리지 않은 강의·멘토링 (최근 것부터)
  const waiting = events.filter((e) => personalEnded(e, today, nowHm) && waitingRecord(e, records)).reverse();
  return (
    <div className="space-y-3 bg-white/55 p-4 sm:p-5">
      <p className="text-xs leading-relaxed text-mute">달력에서 날짜를 고르면 시간표에서 시간을 골라 강의·멘토링·중요한 일정을 넣을 수 있습니다. 멘토만 보고, 고객 예약 화면에는 보이지 않습니다.</p>
      {waiting.length > 0 && (
        <div className="rounded-xl border border-planet-ink/25 bg-sky-0 p-3">
          <h4 className="text-xs font-black text-planet-ink">이력에 올릴 끝난 일정 {waiting.length}</h4>
          <p className="mt-0.5 text-[11px] text-mute">누르면 아래 &lsquo;예약&rsquo; 탭에 열리고, &lsquo;이력에 올리기&rsquo;로 프로필에 올릴 수 있습니다.</p>
          <ul className="mt-2 divide-y divide-ink/10 rounded-lg border border-ink/10 bg-white">
            {waiting.slice(0, 8).map((e) => (
              <li key={e.id}>
                <button type="button" onClick={() => onPick(e)} className="flex w-full flex-wrap items-start gap-x-2.5 gap-y-0.5 px-3 py-2 text-left hover:bg-sky-0 sm:flex-nowrap">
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
                <button type="button" onClick={() => onPick(e)} className="flex w-full flex-wrap items-start gap-x-2.5 gap-y-0.5 px-3 py-2 text-left hover:bg-sky-0 sm:flex-nowrap">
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

const hm = (hour: number) => `${String(hour).padStart(2, "0")}:00`;
const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
/** 이 일정이 시간표의 hour 칸(hour:00–hour+1:00)에 걸치는지. 끝 시간이 없으면 시작 칸만 */
const covers = (e: Pick<PersonalEvent, "start_time" | "end_time">, hour: number) => {
  if (!e.start_time) return false;
  const from = minutes(e.start_time);
  const until = e.end_time ? minutes(e.end_time) : from + 1;
  return from < (hour + 1) * 60 && until > hour * 60;
};
type Times = { start: string; end: string; allDay: boolean };

/**
 * 개인 일정 시트 · 하루: 시간 편성과 같은 시간표에서 시간을 골라 적는다.
 * 저장하면 그 일정이 아래 '예약' 탭에 열린다 (고치기·지우기·이력에 올리기는 거기서).
 */
export function PersonalDayGrid({ mentor, date, events, missing, others, onSaved, onOpen }: {
  mentor: string;
  date: string;
  events: PersonalEvent[];
  missing: boolean;
  /** 같은 시간의 예약·열린 시간 (겹치지 않게 보여만 준다) */
  others: Map<number, string>;
  onSaved: (id: string) => void;
  onOpen: (id: string) => void;
}) {
  // 고른 시간 (없으면 양식을 닫아 둔다)
  const [times, setTimes] = useState<Times | null>(null);
  if (missing) return <p className="px-4 py-5 text-sm text-mute sm:px-5">{MISSING}</p>;
  // 고른 시간이 걸치는 칸: 처음 칸 ~ 마지막 칸
  const range: [number, number] | null = times && !times.allDay && TIME_RE.test(times.start)
    ? [Math.floor(minutes(times.start) / 60), times.end && TIME_RE.test(times.end) ? Math.max(Math.floor(minutes(times.start) / 60), Math.ceil(minutes(times.end) / 60) - 1) : Math.floor(minutes(times.start) / 60)]
    : null;
  const pick = (hour: number) => {
    let next: [number, number] | null;
    if (!range) next = [hour, hour];
    else {
      const [a, b] = range;
      if (hour < a) next = [hour, b];
      else if (hour > b) next = [a, hour];
      else if (a === b) next = null;
      else if (hour === b) next = [a, b - 1];
      else if (hour === a) next = [a + 1, b];
      else next = [a, hour];
    }
    setTimes(next ? { start: hm(next[0]), end: hm(next[1] + 1), allDay: false } : null);
  };
  // 시간표 밖 일정 (하루 종일, 09–22시 밖)
  const outside = events.filter((e) => !SLOT_HOURS.some((h) => covers(e, h)));
  const formTitle = times?.allDay ? "하루 종일" : times ? personalTimeLabel({ start_time: times.start, end_time: times.end }) : "";

  return (
    <div className="@container bg-white/55 p-3.5 sm:p-4">
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setTimes({ start: "10:00", end: "", allDay: true })} aria-pressed={Boolean(times?.allDay)} className={`min-h-9 rounded-lg px-3 text-xs font-bold ${times?.allDay ? "bg-[#283247] text-white" : "border border-[#283247]/30 bg-white text-[#283247] hover:border-[#283247]"}`}>하루 종일 일정</button>
        {times && <button type="button" onClick={() => setTimes(null)} className="min-h-9 rounded-lg border border-ink/15 bg-white/90 px-3 text-xs font-bold text-mute hover:border-planet-ink hover:text-planet-ink">선택 해제</button>}
      </div>
      <p className="mt-2 text-xs leading-relaxed text-mute"><b className="text-[#283247]">개인 일정</b> 시간을 고르고 내용을 적어 저장하세요. 저장하면 아래 &lsquo;예약&rsquo; 탭에 열립니다.</p>
      {outside.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {outside.map((e) => (
            <button key={e.id} type="button" onClick={() => onOpen(e.id)} className="inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-lg bg-[#283247] px-3 text-left text-xs font-bold text-white hover:brightness-110">
              <span className="shrink-0 tabular-nums opacity-80">{personalTimeLabel(e)}</span><span className="truncate">{e.title}</span>
            </button>
          ))}
        </div>
      )}
      <ul className="mt-3 grid grid-cols-2 gap-1.5 @min-[19rem]:grid-cols-3">
        {SLOT_HOURS.map((hour) => {
          const time = slotLabel(hour);
          const event = events.find((e) => covers(e, hour));
          if (event) {
            return (
              <li key={hour}>
                <button type="button" onClick={() => onOpen(event.id)} aria-label={`${time} ${event.title}, 예약 탭에서 보기`} className="w-full rounded-lg border border-transparent bg-[#283247] px-2 py-2 text-left text-white transition-colors hover:brightness-110">
                  <span className="block text-xs font-bold tabular-nums">{time}</span>
                  <span className="block truncate text-xs font-semibold">{event.title}</span>
                </button>
              </li>
            );
          }
          const on = Boolean(range && hour >= range[0] && hour <= range[1]);
          const other = others.get(hour);
          return (
            <li key={hour}>
              <button type="button" data-fx="moon" onClick={() => pick(hour)} aria-pressed={on} aria-label={`${time} ${on ? "선택 해제" : "고르기"}${other ? ` (${other})` : ""}`} className={`w-full rounded-lg border px-2 py-2 text-left transition-colors ${on ? "border-[#283247] bg-[#eceef3] text-[#283247] ring-1 ring-[#283247]" : "border-ink/10 bg-white text-mute hover:border-planet-ink hover:bg-sky-0"}`}>
                <span className="block text-xs font-bold tabular-nums">{time}</span>
                <span className="block truncate text-xs font-semibold">{on ? `✓ 선택${other ? ` · 겹침: ${other}` : ""}` : other ?? "비어 있음"}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {times && (
        <div className="mt-3 rounded-xl border border-[#283247]/25 bg-white p-3">
          <p className="mb-2 text-xs font-black text-[#283247]">{dateLabel(date)} · {formTitle} 새 개인 일정</p>
          <PersonalForm
            mentor={mentor}
            date={date}
            times={times}
            onTimes={setTimes}
            onDone={(id) => { setTimes(null); if (id) onSaved(id); }}
            onCancel={() => setTimes(null)}
          />
        </div>
      )}
    </div>
  );
}

/** 예약 탭 상세: 고른 개인 일정 한 건 (고치기·지우기·이력에 올리기) */
export function PersonalEventCard({ mentor, event, today, records }: { mentor: string; event: PersonalEvent; today: string; records: Records }) {
  const [nowHm] = useState(kstNowHm);
  const [editing, setEditing] = useState(false);
  const [removing, startRemoving] = useTransition();
  const [error, setError] = useState("");
  const remove = () => {
    if (!window.confirm(`'${event.title}' 일정을 지울까요?`)) return;
    setError("");
    const form = new FormData();
    form.set("mentor", mentor);
    form.set("id", event.id);
    startRemoving(async () => {
      const r = await deletePersonalEvent(form);
      if (r.error) setError(r.error);
    });
  };
  return (
    <div className="rounded-2xl border border-ink/10 bg-white p-3.5">
      <p className="text-[11px] font-black text-[#283247]">{dateLabel(event.date)} · 개인 일정</p>
      {editing ? (
        <div className="mt-2"><PersonalForm mentor={mentor} date={event.date} event={event} onDone={() => setEditing(false)} /></div>
      ) : (
        <>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-xs font-bold tabular-nums">{personalTimeLabel(event)}</span>
            {kindsOf(event).map(personalKindOf).map((k) => <span key={k.kind} className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${k.tone}`}>{k.label}</span>)}
          </div>
          <p className="mt-1 break-keep text-sm font-black leading-snug">{event.title}</p>
          {event.place && <p className="mt-0.5 text-xs text-mute">{event.place}</p>}
          {event.memo && <p className="mt-0.5 whitespace-pre-line text-xs text-mute">{event.memo}</p>}
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <button type="button" onClick={() => setEditing(true)} className="min-h-9 rounded-lg border border-ink/15 bg-white px-3 text-xs font-bold text-planet-ink hover:border-planet-ink">고치기</button>
            <button type="button" disabled={removing} onClick={remove} className="min-h-9 rounded-lg px-2 text-xs font-bold text-mute hover:text-[#b33d3d] disabled:opacity-50">지우기</button>
          </div>
          {/* 끝난 일정은 프로필 활동 이력(강의·기관 멘토링)에 올릴 수 있다 */}
          {personalEnded(event, today, nowHm) ? (
            <div className="mt-2 border-t border-ink/10 pt-2">
              <RecordButton mentor={mentor} kinds={recordKindsOf(event)} chooseKind records={records} draft={recordDraftOf(event)} />
            </div>
          ) : waitingRecord(event, records) ? (
            <p className="mt-2 border-t border-ink/10 pt-2 text-[11px] text-mute">일정이 끝나면 여기서 프로필 이력에 올릴 수 있습니다.</p>
          ) : null}
        </>
      )}
      {error && <p role="alert" className="mt-2 text-xs font-semibold text-[#9a3030]">{error}</p>}
    </div>
  );
}

/** 넣기·고치기 양식. 저장하면 닫힌다. 시간은 시간표에서 받거나(times) 스스로 둔다 */
function PersonalForm({ mentor, date, event, times, onTimes, onDone, onCancel }: {
  mentor: string;
  date: string;
  event?: PersonalEvent;
  times?: Times;
  onTimes?: (t: Times) => void;
  onDone: (id?: string) => void;
  onCancel?: () => void;
}) {
  // 구분은 여러 개 (예: 강의 + 멘토링)
  const [kinds, setKinds] = useState<PersonalKind[]>(event ? kindsOf(event) : ["lecture"]);
  const toggle = (k: PersonalKind) => setKinds((list) => (list.includes(k) ? list.filter((x) => x !== k) : [...list, k]));
  const [own, setOwn] = useState<Times>({ start: event?.start_time || "10:00", end: event?.end_time ?? "", allDay: event ? !event.start_time : false });
  const t = times ?? own;
  const setT = onTimes ?? setOwn;
  const [state, action, pending] = useActionState(async (prev: PersonalResult, form: FormData) => {
    const r = await savePersonalEvent(prev, form);
    if (r.ok) onDone(r.id);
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
        <div className={`mt-1 flex flex-wrap items-center gap-1.5 ${fx.sky}`} role="group" aria-label="구분 (여러 개 고를 수 있습니다)">
          {PERSONAL_KINDS.map((k) => {
            const on = kinds.includes(k.kind);
            return (
              <button key={k.kind} type="button" onClick={() => toggle(k.kind)} aria-pressed={on} className={`inline-flex min-h-9 items-center gap-1 rounded-full px-3 text-xs font-bold ${on ? "bg-planet-ink text-white" : "border border-ink/15 bg-white text-mute hover:text-ink"}`}>
                <span aria-hidden="true">{on ? "✓" : "+"}</span>{k.label}
              </button>
            );
          })}
          <Constellation />
        </div>
      </div>
      <label className="text-xs font-bold">일정 이름 *
        <input name="title" required maxLength={80} defaultValue={event?.title} placeholder="예: ○○대학교 창업 특강" className={`mt-1 ${input}`} />
      </label>
      {/* 휴대폰: 시작·끝 두 칸 한 줄, 하루 종일은 아래 줄. 10분 단위로 고칠 수 있다 */}
      <div className="grid grid-cols-2 items-end gap-2 sm:flex sm:flex-wrap">
        <label className="min-w-0 text-xs font-bold">시작
          <input name="start_time" type="time" step={600} required={!t.allDay} disabled={t.allDay} value={t.start} onChange={(e) => setT({ ...t, start: e.target.value })} className={`mt-1 block ${input} sm:w-32 disabled:bg-sky-1 disabled:text-mute`} />
        </label>
        <label className="min-w-0 text-xs font-bold">끝
          <input name="end_time" type="time" step={600} disabled={t.allDay} value={t.end} onChange={(e) => setT({ ...t, end: e.target.value })} className={`mt-1 block ${input} sm:w-32 disabled:bg-sky-1 disabled:text-mute`} />
        </label>
        <label className="col-span-2 flex min-h-10 items-center gap-2 text-xs font-bold">
          <input type="checkbox" name="all_day" checked={t.allDay} onChange={(e) => setT({ ...t, allDay: e.target.checked, start: t.start || "10:00" })} className="size-4 accent-planet-ink" />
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
        <button type="submit" disabled={pending || !kinds.length} className="min-h-10 flex-1 rounded-lg bg-[#283247] px-4 text-xs font-bold text-white hover:brightness-110 disabled:opacity-50 sm:flex-none">{pending ? "저장 중…" : event ? "고친 내용 저장" : "일정 저장"}</button>
        <button type="button" onClick={onCancel ?? (() => onDone())} className="min-h-10 rounded-lg border border-ink/15 bg-white px-3 text-xs font-bold text-mute hover:text-ink">취소</button>
      </div>
    </form>
  );
}
