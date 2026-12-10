"use client";

import { useActionState, useMemo, useState } from "react";
import { requestBooking } from "./schedule-actions";
import type { FormState } from "@/lib/mentoring/form";
import { dateLabel, MEETING_MODE_LABEL, meetingPlaces, slotLabel, splitStarts, timeLabel, type MeetingMode, type Slot } from "@/lib/mentoring/config";
import { MeetingModeBadge, MEETING_MODE_COLORS } from "./MeetingModeBadge";

const DOW = ["일", "월", "화", "수", "목", "금", "토"];
const STATE_LABEL = { open: "신청 가능", pending: "확인 중", booked: "예약 완료" } as const;
const shortDate = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8))}(${DOW[new Date(`${d}T00:00:00`).getDay()]})`;
const monthLabel = (month: string) => `${month.slice(0, 4)}년 ${Number(month.slice(5))}월`;
const preferredDate = (slots: Slot[]) => slots.find((slot) => slot.state === "open")?.date ?? slots[0]?.date ?? null;
const MONTH_BUTTON = "grid h-9 w-9 place-items-center rounded-full border border-ink/10 bg-white text-2xl leading-none text-ink transition-colors enabled:hover:border-planet-ink enabled:hover:text-planet-ink disabled:opacity-35";
const FIELD_INPUT = "mt-1.5 w-full rounded-xl border border-ink/15 bg-white px-3 py-2.5 text-base outline-none focus:border-planet-ink focus:ring-2 focus:ring-planet-ink/20";

export function BookingPanel({ mentor, mentorName, slots, place = "", project = "", sessionNote = "" }: { mentor: string; mentorName: string; slots: Slot[]; place?: string; project?: string; sessionNote?: string }) {
  const byDate = useMemo(() => {
    const m = new Map<string, Slot[]>();
    for (const s of slots) m.set(s.date, [...(m.get(s.date) ?? []), s]);
    return m;
  }, [slots]);
  const months = useMemo(() => Array.from(new Set(slots.map((s) => s.date.slice(0, 7)))).sort(), [slots]);
  const firstDate = preferredDate(slots);
  const [month, setMonth] = useState(firstDate?.slice(0, 7) ?? "");
  const [date, setDate] = useState(firstDate);
  const [hour, setHour] = useState<number | null>(null);
  // 1:1 나누기 칸: 고른 시작 분
  const [minute, setMinute] = useState<number | null>(null);
  const [state, action, pending] = useActionState<FormState, FormData>(requestBooking, {});

  if (!months.length) {
    return (
      <section className="rounded-3xl border border-ink/10 bg-white p-6 sm:p-8">
        <h2 className="text-lg font-bold">아직 예약 가능한 일정이 없습니다</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-mute">{mentorName} 멘토가 새 일정을 열면 이곳에서 확인할 수 있습니다.</p>
      </section>
    );
  }

  const visibleMonth = months.includes(month) ? month : (firstDate?.slice(0, 7) ?? months[0]);
  const monthIndex = months.indexOf(visibleMonth);
  const previousMonth = months[monthIndex - 1];
  const nextMonth = months[monthIndex + 1];
  const [y, m] = visibleMonth.split("-").map(Number);
  const firstDow = new Date(y, m - 1, 1).getDay();
  const days = new Date(y, m, 0).getDate();
  const activeDate = date?.startsWith(visibleMonth) && byDate.has(date)
    ? date
    : preferredDate(slots.filter((slot) => slot.date.startsWith(visibleMonth)));
  const daySlots = activeDate ? (byDate.get(activeDate) ?? []) : [];
  const activeSlot = date === activeDate ? daySlots.find((slot) => slot.hour === hour && slot.state === "open") : undefined;
  // 나눈 칸이면 아직 비어 있는 시간만 고를 수 있다
  const freeParts = activeSlot && activeSlot.split > 1 ? splitStarts(activeSlot.split).filter((x) => !activeSlot.parts.includes(x)) : [];
  const activeMinute = activeSlot && activeSlot.split > 1 ? (minute !== null && freeParts.includes(minute) ? minute : null) : 0;
  const partMinutes = activeSlot && activeSlot.split > 1 ? 60 / activeSlot.split : 60;

  function moveToMonth(target: string) {
    setMonth(target);
    setDate(preferredDate(slots.filter((slot) => slot.date.startsWith(target))));
    setHour(null);
  }

  const openDates = Array.from(byDate.entries())
    .filter(([d, list]) => d.startsWith(visibleMonth) && list.some((slot) => slot.state === "open"))
    .map(([d]) => d)
    .sort();
  const pickDate = (d: string) => {
    setDate(d);
    setHour(null);
  };

  return (
    <div className="grid items-start gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <section aria-labelledby="booking-date" className="rounded-3xl border border-ink/10 bg-white p-4 sm:p-6">
        <p className="font-mono text-[11px] font-semibold tracking-[0.16em] text-planet-ink">STEP 01 · 날짜 선택</p>
        <div className="mt-3 flex items-center justify-between gap-2">
          <h2 id="booking-date" aria-live="polite" className="font-display text-4xl leading-none text-planet sm:text-5xl">
            {y}. {String(m).padStart(2, "0")}
          </h2>
          <div className="flex gap-1.5">
            <button type="button" onClick={() => moveToMonth(previousMonth)} disabled={pending || !previousMonth} aria-label={previousMonth ? `${monthLabel(previousMonth)} 보기` : "이전 달"} className={MONTH_BUTTON}>
              <span aria-hidden="true">‹</span>
            </button>
            <button type="button" onClick={() => moveToMonth(nextMonth)} disabled={pending || !nextMonth} aria-label={nextMonth ? `${monthLabel(nextMonth)} 보기` : "다음 달"} className={MONTH_BUTTON}>
              <span aria-hidden="true">›</span>
            </button>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-7 gap-1.5 text-center font-mono text-[11px] font-semibold text-mute">
          {DOW.map((d, i) => (
            <div key={d} className={i === 0 ? "text-[#c95b5b]" : i === 6 ? "text-[#4a6fb5]" : ""}>
              {d}
            </div>
          ))}
        </div>
        <div className="mt-1.5 grid grid-cols-7 gap-1.5">
          {Array.from({ length: firstDow }, (_, i) => (
            <div key={`e${i}`} aria-hidden="true" />
          ))}
          {Array.from({ length: days }, (_, i) => {
            const d = `${visibleMonth}-${String(i + 1).padStart(2, "0")}`;
            const dow = (firstDow + i) % 7;
            const dowTone = dow === 0 ? "text-[#c95b5b]" : dow === 6 ? "text-[#4a6fb5]" : "text-[#8a93a8]";
            const slotsForDate = byDate.get(d);
            const open = slotsForDate?.filter((slot) => slot.state === "open").length ?? 0;
            const selected = d === activeDate;
            if (!slotsForDate)
              return (
                <div key={d} aria-hidden="true" className={`h-14 rounded-xl bg-sky-0 p-1.5 font-mono text-xs font-semibold sm:h-16 ${dowTone}`}>
                  {i + 1}
                </div>
              );
            return (
              <button
                key={d}
                type="button"
                disabled={pending}
                aria-label={`${dateLabel(d)} ${open ? `신청 가능한 시간 ${open}개` : "마감"}`}
                aria-pressed={selected}
                onClick={() => pickDate(d)}
                className={`relative h-14 rounded-xl p-1.5 text-left transition sm:h-16 ${
                  selected
                    ? "bg-ink text-white shadow-lg ring-2 ring-planet-soft ring-offset-2"
                    : open
                      ? "bg-gradient-to-br from-[#3a74e0] to-[#5a63e6] text-white shadow-[0_8px_16px_-10px_rgba(58,116,224,0.9)] hover:brightness-110"
                      : "bg-sky-1 text-mute"
                }`}
              >
                <span className="font-mono text-xs font-semibold">{i + 1}</span>
                <span className="absolute bottom-1.5 left-1.5 text-[10px] font-extrabold opacity-90">{open ? `${open}칸` : "마감"}</span>
              </button>
            );
          })}
        </div>
        <p className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-mute">
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-3 w-3 rounded bg-[#3a74e0]" /> 멘토 가능일
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-3 w-3 rounded bg-sky-1" /> 모두 신청됨
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-3 w-3 rounded border border-ink/10 bg-sky-0" /> 운영 안 함
          </span>
        </p>
        {openDates.length > 0 && (
          <div className="mt-4 border-t border-ink/10 pt-3">
            <p className="font-mono text-[10px] font-semibold tracking-[0.16em] text-mute">{Number(visibleMonth.slice(5))}월 가능일</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {openDates.map((d) => (
                <button
                  key={d}
                  type="button"
                  disabled={pending}
                  onClick={() => pickDate(d)}
                  className={`rounded-full border px-3 py-1 text-xs font-extrabold transition-colors ${
                    d === activeDate ? "border-ink bg-ink text-white" : "border-planet-ink/25 bg-white text-planet-ink hover:border-planet-ink"
                  }`}
                >
                  {shortDate(d)}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      <section aria-labelledby="booking-time" className="rounded-3xl border border-ink/10 bg-white p-4 sm:p-6">
        <p className="font-mono text-[11px] font-semibold tracking-[0.16em] text-planet-ink">STEP 02 · 시간 선택</p>
        {activeDate ? (
          <>
            <div className="mt-3 flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
              <h2 id="booking-time" aria-live="polite" className="text-xl font-black tracking-tight">{dateLabel(activeDate)}</h2>
              <p className="font-mono text-[11px] text-mute">KST · 1시간 단위</p>
            </div>
            <div className="mt-3" role="group" aria-label="하루 시간표">
              <div className="grid grid-cols-[8.25rem_1fr_auto] gap-2 border-b-2 border-ink px-2 pb-1.5 font-mono text-[10px] font-semibold tracking-[0.12em] text-mute">
                <span>TIME</span>
                <span>상태</span>
                <span>방식</span>
              </div>
              {daySlots.map(({ hour: h, state: st, modes, capacity, taken, split }) => {
                const can = st === "open";
                const on = activeSlot?.hour === h;
                return (
                  <button
                    key={h}
                    type="button"
                    disabled={pending || !can}
                    aria-pressed={on}
                    onClick={() => {
                      setDate(activeDate);
                      setHour(h);
                      setMinute(null);
                    }}
                    className={`grid w-full grid-cols-[8.25rem_1fr_auto] items-center gap-2 border-b px-2 py-2.5 text-left transition-colors ${
                      on ? "rounded-xl border-transparent bg-ink text-white" : can ? "border-ink/10 hover:bg-sky-0" : "cursor-not-allowed border-ink/10"
                    }`}
                  >
                    <span className={`whitespace-nowrap font-mono text-xs font-semibold sm:text-sm ${on ? "text-planet-soft" : can ? "text-planet-ink" : "text-mute/60 line-through"}`}>{slotLabel(h)}</span>
                    <span className={`text-sm font-bold ${on ? "text-white" : can ? "text-ink" : "text-mute/70"}`}>
                      {on ? "선택됨" : STATE_LABEL[st]}
                      {capacity > 1 && (
                        <span className={`ml-1.5 whitespace-nowrap text-[11px] font-bold ${on ? "text-planet-soft" : can ? "text-planet-ink" : "text-mute/60"}`}>
                          {split > 1 ? (can ? `1:1 ${60 / split}분씩 · ${capacity - taken}칸 남음` : "1:1 마감") : can ? `그룹 · ${capacity - taken}/${capacity}자리 남음` : `${capacity}명 마감`}
                        </span>
                      )}
                    </span>
                    <span className="flex flex-wrap justify-end gap-1">
                      {can ? (
                        modes.length ? modes.map((mode) => <MeetingModeBadge key={mode} mode={mode} />) : <MeetingModeBadge mode={null} />
                      ) : (
                        <span className="text-xs text-mute/60">—</span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>

            {activeSlot ? (
              <form action={action} className="mt-5 space-y-4 border-t border-ink/10 pt-5" aria-labelledby="booking-application">
                <input type="hidden" name="mentor" value={mentor} />
                <input type="hidden" name="project" value={project} />
                <input type="hidden" name="date" value={activeDate} />
                <input type="hidden" name="hour" value={activeSlot.hour} />
                {activeMinute !== null && <input type="hidden" name="minute" value={activeMinute} />}
                {/* 자동 입력 방지 (사람에게는 보이지 않음) */}
                <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
                <div>
                  <p className="font-mono text-[11px] font-semibold tracking-[0.16em] text-planet-ink">STEP 03 · 멘토링 신청</p>
                  <h3 id="booking-application" className="sr-only">멘토링 신청</h3>
                  <p className="mt-2 rounded-xl bg-gradient-to-br from-[#3a74e0] to-[#5a63e6] px-3.5 py-2.5 text-sm font-bold text-white shadow-[0_8px_16px_-10px_rgba(58,116,224,0.9)]">
                    {mentorName} 멘토 · {dateLabel(activeDate)} · {activeMinute !== null ? timeLabel(activeSlot.hour, activeMinute, partMinutes) : slotLabel(activeSlot.hour)}
                    {activeSlot.split > 1 && <span className="mt-0.5 block text-xs font-semibold text-white/85">1:1로 {partMinutes}분씩 진행하는 시간입니다. 아래에서 시작 시간을 골라 주세요</span>}
                    {activeSlot.split === 1 && activeSlot.capacity > 1 && <span className="mt-0.5 block text-xs font-semibold text-white/85">최대 {activeSlot.capacity}명이 함께 참여하는 시간입니다 · 남은 자리 {activeSlot.capacity - activeSlot.taken}</span>}
                  </p>
                </div>
                {activeSlot.split > 1 && (
                  <fieldset className="rounded-xl border border-ink/10 bg-sky-0 px-3 py-2.5">
                    <legend className="px-1 text-xs font-black">시작 시간 ({partMinutes}분 1:1)</legend>
                    <div className="flex flex-wrap gap-1.5">
                      {splitStarts(activeSlot.split).map((x) => {
                        const free = freeParts.includes(x);
                        const on = activeMinute === x;
                        return (
                          <button key={x} type="button" disabled={!free} aria-pressed={on} onClick={() => setMinute(x)} className={`rounded-lg border px-2.5 py-1.5 font-mono text-xs font-bold ${on ? "border-ink bg-ink text-white" : free ? "border-planet/35 bg-white text-planet-ink hover:border-planet-ink" : "cursor-not-allowed border-ink/5 bg-white/60 text-mute/60 line-through"}`}>
                            {timeLabel(activeSlot.hour, x, partMinutes)}
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>
                )}
                <BookingModeField key={`${activeDate}-${activeSlot.hour}-${activeSlot.modes.join("-")}`} modes={activeSlot.modes} />
                <MeetingInfo modes={activeSlot.modes} place={activeSlot.place || place} />
                {sessionNote && <p className="rounded-xl border border-ink/10 bg-white px-3.5 py-2.5 text-sm font-semibold">{sessionNote}</p>}
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field name="name" label="이름" required autoComplete="name" maxLength={40} />
                  <Field name="org" label="소속 (회사·팀)" required autoComplete="organization" maxLength={80} />
                  <Field name="email" label="이메일" type="email" required autoComplete="email" />
                  <Field name="phone" label="연락처" type="tel" required autoComplete="tel" maxLength={30} placeholder="010-0000-0000" />
                </div>
                <label className="block">
                  <span className="text-sm font-semibold">신청 내용 <span className="text-xs font-normal text-mute">(선택)</span></span>
                  <textarea
                    name="message"
                    rows={4}
                    maxLength={2000}
                    placeholder="멘토링에서 이야기하고 싶은 내용을 적어 주세요."
                    className={FIELD_INPUT}
                  />
                </label>
                <label className="flex items-start gap-2.5 text-xs leading-relaxed text-mute">
                  <input type="checkbox" name="consent" required className="mt-0.5 h-4 w-4 shrink-0 accent-planet-ink" />
                  <span>
                    멘토링 일정 조율과 진행 안내를 위해 이름, 소속, 이메일, 연락처, 신청 내용을 수집·이용하는 데 동의합니다. 멘토링 종료 후 1년이 지나면 파기합니다.
                  </span>
                </label>
                {state.error && <p role="alert" className="rounded-xl bg-[#fdecec] px-3 py-2 text-sm font-semibold text-[#b33d3d]">{state.error}</p>}
                <button
                  type="submit"
                  disabled={pending || activeMinute === null}
                  className="w-full rounded-xl bg-planet-ink px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-ink disabled:opacity-60"
                >
                  {pending ? "신청 중…" : "멘토링 신청하기"}
                </button>
                <p className="text-center text-xs text-mute">멘토가 확정하면 이메일로 알려 드립니다.</p>
              </form>
            ) : (
              <p className="mt-4 text-sm leading-relaxed text-mute">
                {daySlots.some((slot) => slot.state === "open") ? "시간을 선택하면 신청서를 작성할 수 있습니다." : "이 날짜는 예약이 마감됐습니다. 다른 날짜를 선택해 주세요."}
              </p>
            )}
          </>
        ) : (
          <p className="mt-4 text-sm text-mute">달력에서 날짜를 선택해 주세요.</p>
        )}
      </section>
    </div>
  );
}

/** 대면이면 멘토가 등록한 장소를 미리 보여 주고 (여러 곳이면 고르게), 비대면 링크는 확정 뒤에 알린다 */
function MeetingInfo({ modes, place }: { modes: MeetingMode[]; place: string }) {
  const places = meetingPlaces(place);
  const rows: [string, string][] = [];
  if (modes.includes("in_person") && places.length < 2) rows.push(["대면 장소", places[0] || "확정 때 멘토가 안내합니다"]);
  if (modes.includes("remote")) rows.push(["비대면 링크", "확정되면 접속 링크를 메일로 보내 드립니다"]);
  const choose = modes.includes("in_person") && places.length > 1;
  if (!rows.length && !choose) return null;
  return (
    <>
    {choose && (
      <fieldset className="rounded-xl border border-ink/10 bg-sky-0 px-3.5 py-3">
        <legend className="px-1 text-sm font-semibold">대면 장소 {modes.includes("remote") && <span className="text-xs font-semibold text-mute">(대면으로 신청할 때)</span>}</legend>
        <div className="mt-1 grid gap-1.5">
          {places.map((x, i) => (
            <label key={x} className="flex min-h-10 cursor-pointer items-center gap-2.5 rounded-lg border border-ink/10 bg-white px-3 py-2 text-sm font-semibold has-[:checked]:border-planet-ink has-[:checked]:ring-1 has-[:checked]:ring-planet-ink">
              <input type="radio" name="meeting_place" value={x} defaultChecked={i === 0} className="size-4 shrink-0 accent-[#1f4f8f]" />
              {x}
            </label>
          ))}
        </div>
      </fieldset>
    )}
    {rows.length > 0 && (
    <dl className="grid grid-cols-[5.5rem_1fr] gap-x-3 gap-y-1.5 rounded-xl border border-ink/10 bg-sky-0 px-3.5 py-3 text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="font-mono text-[11px] font-semibold tracking-wider text-mute">{k}</dt>
          <dd className="font-semibold">{v}</dd>
        </div>
      ))}
    </dl>
    )}
    </>
  );
}

function BookingModeField({ modes }: { modes: MeetingMode[] }) {
  if (modes.length <= 1) {
    return (
      <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
        <span>멘토링 방식</span>
        <MeetingModeBadge mode={modes[0] ?? null} />
        {modes[0] && <input type="hidden" name="meeting_mode" value={modes[0]} />}
      </div>
    );
  }

  return (
    <fieldset>
      <legend className="text-sm font-semibold">멘토링 방식</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {modes.map((mode) => (
          <label key={mode} className={`inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border px-3 text-sm font-bold ${MEETING_MODE_COLORS[mode]}`}>
            <input type="radio" name="meeting_mode" value={mode} required className="size-4 accent-current" />
            {MEETING_MODE_LABEL[mode]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Field({ name, label, ...rest }: { name: string; label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block">
      <span className="text-sm font-semibold">
        {label}
        {rest.required && <span className="text-planet-ink"> *</span>}
      </span>
      <input
        name={name}
        maxLength={120}
        {...rest}
        className={FIELD_INPUT}
      />
    </label>
  );
}
