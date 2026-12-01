"use client";

import { useCallback, useState } from "react";
import { SLOT_HOURS, dateLabel, meetingModesFor, slotLabel, type Booking, type Project } from "@/lib/mentoring/config";
import { SCHEDULE_TONE, projectTone, type SheetTone } from "@/lib/mentoring/palette";
import type { Avail } from "@/lib/mentoring/store";
import { toggleDay, toggleSlot } from "../actions";
import { DaySchedulePopover } from "./DaySchedulePopover";
import { MeetingModeCheckboxes } from "./MeetingModeCheckboxes";

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
const monthLabel = (month: string) => `${month.slice(0, 4)}년 ${Number(month.slice(5))}월`;
const monthButton = "grid size-10 place-items-center rounded-xl border border-ink/10 bg-white text-xl leading-none transition-colors hover:border-planet-ink hover:text-planet-ink";

type AvailabilityCalendarProps = {
  projects: Project[];
  activeProject?: string;
  mentor: string;
  name: string;
  today: string;
  requestedMonth?: string;
  requestedDate?: string;
  availability: Avail[];
  bookings: Booking[];
};

/** 시트별 색과 이름 (null = 기본 멘토링 일정) */
type SheetLook = { id: string; name: string; tone: SheetTone };
const lookOf = (projects: Project[], id: string | null | undefined): SheetLook => {
  const x = id ? projects.find((p) => p.id === id) : undefined;
  return x ? { id: x.id, name: x.name, tone: projectTone(x.color) } : { id: "", name: "멘토링 일정", tone: SCHEDULE_TONE };
};

export function AvailabilityCalendar({ projects, activeProject, mentor, name, today, requestedMonth, requestedDate, availability, bookings }: AvailabilityCalendarProps) {
  const editable = projects.filter((x) => x.status === "active");
  const [year, currentMonth] = today.split("-").map(Number);
  const months = Array.from({ length: 3 }, (_, i) => new Date(Date.UTC(year, currentMonth - 1 + i, 1)).toISOString().slice(0, 7));
  // 날짜·달·시트 고르기는 서버를 거치지 않고 바로 바꾼다 (주소만 따라 바꿔 새로고침해도 유지)
  const [month, setMonthState] = useState(requestedMonth && months.includes(requestedMonth) ? requestedMonth : months[0]);
  const [picked, setPicked] = useState<string | null>(requestedDate ?? null);
  const [sheet, setSheet] = useState(activeProject ?? "");
  const active = lookOf(editable, sheet);
  const syncUrl = useCallback(
    (next: { m: string; date: string | null; proj: string }) => {
      const q = new URLSearchParams({ mentor, m: next.m, ...(next.proj ? { proj: next.proj } : {}), ...(next.date ? { date: next.date } : {}) });
      window.history.replaceState(window.history.state, "", `/mentoring/admin?${q}${window.location.hash}`);
    },
    [mentor]
  );
  const choose = (date: string | null) => {
    setPicked(date);
    syncUrl({ m: month, date, proj: active.id });
  };
  const goMonth = (m: string) => {
    setMonthState(m);
    setPicked(null);
    syncUrl({ m, date: null, proj: active.id });
  };
  const pickSheet = (id: string) => {
    setSheet(id);
    syncUrl({ m: month, date: picked, proj: id });
  };
  const index = months.indexOf(month);
  const previous = months[index - 1];
  const next = months[index + 1];
  const [visibleYear, visibleMonth] = month.split("-").map(Number);
  const firstWeekday = new Date(Date.UTC(visibleYear, visibleMonth - 1, 1)).getUTCDay();
  const dayCount = new Date(Date.UTC(visibleYear, visibleMonth, 0)).getUTCDate();
  const dates = Array.from({ length: dayCount }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
  const selected = picked && dates.includes(picked) && picked >= today ? picked : null;
  const open = new Map(availability.map((entry) => [`${entry.date}-${entry.hour}`, entry]));
  const busy = new Map<string, Booking>();
  for (const booking of bookings) {
    if (booking.status === "requested" || booking.status === "confirmed") busy.set(`${booking.date}-${booking.hour}`, booking);
  }


  return (
    <section id="availability" aria-labelledby="availability-heading" className="mt-8 scroll-mt-24">
      <h2 id="availability-heading" className="text-lg font-black">{name} 멘토 가능 시간 관리</h2>
      <div className="mt-3 rounded-3xl border border-ink/10 bg-white p-3.5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink/10 px-1 pb-4">
          <h3 className="text-3xl font-black leading-none tracking-tight tabular-nums sm:text-4xl">{monthLabel(month)}</h3>
          <nav aria-label="달력 월 이동" className="flex items-center gap-2">
            {index > 0 && <button type="button" onClick={() => goMonth(months[0])} className="inline-flex min-h-10 items-center rounded-lg px-2 text-sm font-semibold text-planet-ink hover:bg-sky-0">이번 달</button>}
            {previous ? (
              <button type="button" onClick={() => goMonth(previous)} aria-label={`${monthLabel(previous)} 보기`} className={monthButton}><span aria-hidden="true">‹</span></button>
            ) : <span aria-hidden="true" className={`${monthButton} opacity-30`}>‹</span>}
            {next ? (
              <button type="button" onClick={() => goMonth(next)} aria-label={`${monthLabel(next)} 보기`} className={monthButton}><span aria-hidden="true">›</span></button>
            ) : <span aria-hidden="true" className={`${monthButton} opacity-30`}>›</span>}
          </nav>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5 px-1">
          <span className="mr-1 text-xs font-bold text-mute">편성할 시트</span>
          {[lookOf(editable, null), ...editable.map((x) => lookOf(editable, x.id))].map((s) => {
            const on = s.id === active.id;
            return (
              <button
                type="button"
                key={s.id || "default"}
                onClick={() => pickSheet(s.id)}
                aria-current={on ? "true" : undefined}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-xs font-bold transition-colors ${on ? `${s.tone.solid} text-white` : `${s.tone.soft} ${s.tone.text} hover:brightness-95`}`}
              >
                <span aria-hidden="true" className={`size-2 rounded-full ${on ? "bg-white" : s.tone.solid}`} />
                {s.name}
              </button>
            );
          })}
        </div>
        <p className="mt-3 px-1 text-sm leading-relaxed text-mute">
          <strong className={`font-semibold ${active.tone.text}`}>{active.name}</strong> 시트로 시간을 엽니다. 날짜의 <strong className="font-semibold text-ink">하루 열기</strong>를 눌러 09:00~22:00의 예약 시간을 편성하세요. 칸의 색은 시트를 나타냅니다.
        </p>
        <div className="mt-4 grid grid-cols-7 gap-1.5 text-center text-xs font-bold text-mute sm:gap-2.5">
          {WEEKDAYS.map((day, i) => <div key={day} className={i === 0 ? "text-[#a94949]" : i === 6 ? "text-planet-ink" : ""}>{day}</div>)}
        </div>
        <div className="mt-2 grid grid-cols-7 gap-1.5 sm:gap-2.5" aria-label={`${monthLabel(month)} 달력`}>
          {Array.from({ length: firstWeekday }, (_, i) => <div key={`empty-${i}`} aria-hidden="true" />)}
          {dates.map((date, i) => {
            if (date < today) return <div key={date} className="min-h-12 rounded-lg bg-sky-0/55 p-1.5 text-sm tabular-nums text-mute/75 sm:min-h-[4.5rem] sm:p-2.5">{i + 1}</div>;

            const count = SLOT_HOURS.filter((hour) => open.has(`${date}-${hour}`) && !busy.has(`${date}-${hour}`)).length;
            const dayTones = [...new Set(SLOT_HOURS.filter((hour) => open.has(`${date}-${hour}`)).map((hour) => open.get(`${date}-${hour}`)!.project ?? ""))].map((id) => lookOf(projects, id || null));
            const isToday = date === today;
            const isSelected = date === selected;
            const label = isSelected ? "하루 접기" : "하루 열기";
            const appearance = isToday
              ? "holo relative isolate overflow-hidden border-ink/10 text-ink"
              : isSelected ? "border-planet-ink bg-sky-1 text-planet-ink" : "border-ink/10 bg-white text-ink hover:border-planet-ink hover:bg-sky-0";
            return (
              <button
                type="button"
                key={date}
                id={`availability-day-${date}`}
                onClick={() => choose(isSelected ? null : date)}
                aria-current={isToday ? "date" : undefined}
                aria-expanded={isSelected}
                aria-haspopup="dialog"
                aria-controls={isSelected ? "availability-times" : undefined}
                aria-label={`${dateLabel(date)}${isToday ? " 오늘" : ""} ${label}, 예약 가능 ${count}개`}
                className={`flex min-h-12 min-w-0 flex-col justify-between rounded-lg border p-1 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-planet-ink sm:min-h-[4.5rem] sm:rounded-xl sm:p-2.5 ${appearance} ${isToday && isSelected ? "ring-2 ring-planet-ink ring-offset-2" : ""}`}
              >
                {isToday && <span aria-hidden="true" className="dots pointer-events-none absolute inset-0 -z-10 opacity-40" />}
                <span className="flex flex-wrap items-baseline justify-between gap-x-1">
                  <span className="text-sm font-black tabular-nums sm:text-lg">{i + 1}</span>
                  {isToday && <span className="rounded-full bg-white/65 px-0.5 text-[9px] font-bold leading-tight text-planet-ink sm:px-1.5 sm:py-0.5 sm:text-[11px]">오늘</span>}
                </span>
                <span className="mt-1 flex flex-wrap items-baseline justify-between gap-x-1">
                  <span className="text-[9px] font-semibold leading-tight text-planet-ink sm:text-xs">{label}</span>
                  {count > 0 && <span className="hidden text-xs font-bold tabular-nums text-mute sm:inline">{count}개</span>}
                </span>
                {dayTones.length > 0 && (
                  <span className="mt-1 flex gap-0.5" aria-hidden="true">
                    {dayTones.map((t) => (
                      <span key={t.id || "default"} title={t.name} className={`h-1.5 flex-1 rounded-full ${t.tone.solid}`} />
                    ))}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {selected && (
        <DaySchedulePopover key={`${mentor}-${selected}`} anchorId={`availability-day-${selected}`} onClose={() => choose(null)} title={`${dateLabel(selected)} 시간 편성`}>
          <DaySchedule date={selected} mentor={mentor} open={open} busy={busy} active={active} projects={projects} />
        </DaySchedulePopover>
      )}
    </section>
  );
}

function DaySchedule({ date, mentor, open, busy, active, projects }: { date: string; mentor: string; open: Map<string, Avail>; busy: Map<string, Booking>; active: SheetLook; projects: Project[] }) {
  const editableHours = SLOT_HOURS.filter((hour) => !busy.has(`${date}-${hour}`));
  const free = editableHours.filter((hour) => !open.has(`${date}-${hour}`)).length;
  const openCount = editableHours.filter((hour) => (open.get(`${date}-${hour}`)?.project ?? "") === active.id && open.has(`${date}-${hour}`)).length;

  return (
    <div className="bg-white/55 p-3.5">
      <div className="flex flex-wrap gap-2">
        {free > 0 && (
          <form action={toggleDay}>
            <input type="hidden" name="mentor" value={mentor} />
            <input type="hidden" name="date" value={date} />
            <input type="hidden" name="project" value={active.id} />
            <input type="hidden" name="open" value="1" />
            <button type="submit" className={`min-h-9 rounded-lg px-3 text-xs font-bold text-white ${active.tone.solid} hover:brightness-110`}>남은 시간 모두 열기 · {active.name}</button>
          </form>
        )}
        {openCount > 0 && (
          <form action={toggleDay}>
            <input type="hidden" name="mentor" value={mentor} />
            <input type="hidden" name="date" value={date} />
            <input type="hidden" name="project" value={active.id} />
            <input type="hidden" name="open" value="0" />
            <button type="submit" className="min-h-9 rounded-lg border border-ink/15 bg-white/90 px-3 text-xs font-bold text-mute hover:border-planet-ink hover:text-planet-ink">{active.name} 시간 닫기</button>
          </form>
        )}
      </div>
      <p className="mt-2 text-xs leading-relaxed text-mute">닫힌 칸을 누르면 <b className={active.tone.text}>{active.name}</b> 시트로 열립니다. 열린 칸을 누르면 닫힙니다. 시간을 연 뒤 가능한 방식을 체크하세요.</p>
      <ul className="mt-3 grid grid-cols-2 gap-1.5 min-[380px]:grid-cols-3">
        {SLOT_HOURS.map((hour) => {
          const key = `${date}-${hour}`;
          const availability = open.get(key);
          const booking = busy.get(key);
          const look = availability ? lookOf(projects, availability.project) : active;
          const time = slotLabel(hour);
          return (
            <li key={hour}>
              {booking ? (
                <div title={`${booking.org} ${booking.name}`} className={`rounded-lg border px-2 py-2 ${booking.status === "confirmed" ? "border-[#cae5d8] bg-[#edf8f1] text-[#1d6a45]" : "border-[#f0dfc1] bg-[#fff5e4] text-[#865510]"}`}>
                  <span className="block text-xs font-bold tabular-nums">{time}</span>
                  <span className="block text-xs font-semibold">{booking.status === "confirmed" ? "확정" : "신청 대기"}</span>
                </div>
              ) : (
                <>
                  <form action={toggleSlot}>
                    <input type="hidden" name="mentor" value={mentor} />
                    <input type="hidden" name="date" value={date} />
                    <input type="hidden" name="hour" value={hour} />
                    <input type="hidden" name="project" value={active.id} />
                    <input type="hidden" name="open" value={availability ? "0" : "1"} />
                    <button type="submit" aria-label={`${time} 예약 ${availability ? "닫기" : "열기"}`} className={`w-full rounded-lg border px-2 py-2 text-left transition-colors hover:border-planet-ink ${availability ? `border-transparent ${look.tone.solid} text-white hover:brightness-110` : "border-ink/10 bg-white text-mute hover:bg-sky-0"}`}>
                      <span className="block text-xs font-bold tabular-nums">{time}</span>
                      <span className="block truncate text-xs font-semibold">{availability ? look.name : "닫힘"}</span>
                    </button>
                  </form>
                  {availability && <MeetingModeCheckboxes mentor={mentor} date={date} hour={hour} modes={meetingModesFor(availability)} />}
                  {availability && hiddenFromRoster(projects, availability) && (
                    <p className="mt-1 rounded-md bg-[#fdecec] px-1.5 py-0.5 text-[10px] font-bold leading-snug text-[#b33d3d]">참가자에게 안 보임 · {hiddenFromRoster(projects, availability)}</p>
                  )}
                </>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** 회차 계획이 있는 프로젝트 시트에서, 그 날짜 회차의 방식이 체크되지 않아 참가자에게 안 보이는 칸이면 필요한 방식 이름 */
function hiddenFromRoster(projects: Project[], slot: Avail): string | null {
  const plan = projects.find((x) => x.id === slot.project)?.plan;
  if (!plan?.length) return null;
  const fits = plan.filter((p) => (!p.from || slot.date >= p.from) && (!p.until || slot.date <= p.until));
  if (!fits.length) return "회차 기간 밖의 날짜";
  return fits.some((p) => slot[p.mode]) ? null : `${[...new Set(fits.map((p) => (p.mode === "remote" ? "비대면" : "대면")))].join("/")} 체크 필요`;
}
