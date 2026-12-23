"use client";

import { Satellite } from "@/components/ui/toggles/Satellite";
import { Saturn } from "@/components/ui/toggles/Marks";
import { EnvelopeIcon } from "./MailToggle";
import type { MentorDocument } from "@/lib/mentoring/documents";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import type { FollowUp } from "@/lib/mentoring/contacts";
import { SLOT_HOURS, meetingPlaces, slotPlace, dateLabel, hasOneOnOne, meetingModesFor, sessionModeLabel, sessionModes, slotCapacity, slotLabel, slotSplit, bookingStartLabel, type Booking, type MeetingDefaults, type Project, type Proposal, type SessionPlan } from "@/lib/mentoring/config";
import { availabilityKey, availabilitySettings, slotSeats, sameAvailability, type AvailabilityChange, type AvailabilitySettings } from "@/lib/mentoring/availability";
import { SCHEDULE_TONE, projectTone, type SheetTone } from "@/lib/mentoring/palette";
import type { Avail } from "@/lib/mentoring/store";
import { saveAvailability } from "../booking-actions";
import { InvitePanel } from "./InvitePanel";
import type { FormState } from "@/lib/mentoring/form";
import { MeetingModeCheckboxes, SlotFormatField, SlotPlaceField, slotFormatLabel } from "./MeetingModeCheckboxes";
import { BookingCard, ProposalCard } from "./BookingActions";
import { byPersonalTime, kindsOf, personalKindOf, personalTimeLabel, type PersonalEvent } from "@/lib/mentoring/personal";
import type { ProfileRecord } from "@/lib/mentoring/profileData";
import { PersonalDayGrid, PersonalEventCard, PersonalStrip, PersonalUpcoming } from "./PersonalSchedule";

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
  visible: boolean;
  availability: Avail[];
  bookings: Booking[];
  proposals: Proposal[];
  defaults: MeetingDefaults;
  /** 메일 링크 등으로 바로 열 예약·역제안 */
  requestedBooking?: string;
  requestedProposal?: string;
  /** 다음 연락일이 오늘이거나 지난 고객 */
  followUps?: FollowUp[];
  /** 개인 일정 (표가 아직 없으면 null) */
  personal?: PersonalEvent[] | null;
  /** 프로필 활동 이력 (개인 일정 '이력에 올리기'에서 이미 있는지 본다) */
  records?: { mentoring: ProfileRecord[]; lecture: ProfileRecord[] };
  /** 멘토링별 안내 메일 재료 (명단과 회차 신청, 메일에 넣을 시트 비밀번호) */
  inviteKits?: Record<string, InviteKit>;
  mentorEmail?: string;
  mailReady?: boolean;
};
type InviteKit = { password: string; people: { name: string; email: string; rounds: number[] }[]; documents?: MentorDocument[] | null };
const NO_KITS: Record<string, InviteKit> = {};

/** 예약 탭에서 상세로 열어 둔 예약·역제안·개인 일정 (없으면 목록) */
type Focus = { kind: "booking" | "proposal" | "personal"; id: string } | null;
/** 아래 카드의 탭: 그날 일정 · 예약 (처리할 일 → 다가오는 예약 → 지난 기록을 한 목록으로, 누르면 그 자리에 상세) */
type PanelId = "day" | "booking";

/** 시트별 색과 이름. 멘토링이 없는 시간(예전 일반 시트)은 멘티에게 보이지 않는다 */
type SheetLook = { id: string; name: string; tone: SheetTone };
const lookOf = (projects: Project[], id: string | null | undefined): SheetLook => {
  const x = id ? projects.find((p) => p.id === id) : undefined;
  return x ? { id: x.id, name: x.name, tone: projectTone(x.color) } : { id: "", name: "멘토링 미지정", tone: SCHEDULE_TONE };
};
/** 멘토 전용 전체 보기: 모든 멘토링의 시간과 예약을 한 달력에 (편성은 멘토링 시트에서) */
const OVERVIEW: SheetLook = { id: "", name: "전체 보기", tone: SCHEDULE_TONE };
const NO_RECORDS = { mentoring: [], lecture: [] };
/** 개인 일정 시트: 멘토링 밖의 강의·중요한 일정 (멘토만 본다) */
const PERSONAL_ID = "personal";
const PERSONAL_TONE: SheetTone = { solid: "bg-[#283247]", soft: "bg-[#eceef3]", text: "text-[#283247]", line: "border-t-[#283247]", ring: "border-[#283247]", hex: "#283247" };
const PERSONAL: SheetLook = { id: PERSONAL_ID, name: "개인 일정", tone: PERSONAL_TONE };
const modeName = (x: { in_person?: boolean; remote?: boolean } | null | undefined) =>
  [x?.in_person && "대면", x?.remote && "비대면"].filter(Boolean).join("·") || "방식 미정";

type SlotEdit = Pick<AvailabilityChange, "hour" | "after">;

export function AvailabilityCalendar({ projects, activeProject, mentor, name, today, requestedMonth, requestedDate, visible, availability, bookings, proposals, defaults, requestedBooking, requestedProposal, followUps = [], personal = [], records = NO_RECORDS, inviteKits = NO_KITS, mentorEmail = "", mailReady = false }: AvailabilityCalendarProps) {
  const editable = projects.filter((x) => x.status === "active");
  const [year, currentMonth] = today.split("-").map(Number);
  const thisMonth = today.slice(0, 7);
  // 지난 달은 예약 기록이 남아 있는 가장 이른 달까지, 앞으로는 두 달 뒤까지 넘겨 본다
  const earliest = bookings.reduce((m, b) => (b.date.slice(0, 7) < m ? b.date.slice(0, 7) : m), thisMonth);
  const [firstYear, firstMonth] = earliest.split("-").map(Number);
  const span = (year - firstYear) * 12 + (currentMonth - firstMonth);
  const months = Array.from({ length: span + 3 }, (_, i) => new Date(Date.UTC(firstYear, firstMonth - 1 + i, 1)).toISOString().slice(0, 7));
  // 주소로 받은 예약이 있으면 그 날짜·달을 펼친 채로 시작한다
  const linkedBooking = requestedBooking ? bookings.find((b) => b.id === requestedBooking) : undefined;
  const linkedMonth = linkedBooking && months.includes(linkedBooking.date.slice(0, 7)) ? linkedBooking.date.slice(0, 7) : undefined;
  // 날짜·달·시트 고르기는 서버를 거치지 않고 바로 바꾼다 (주소만 따라 바꿔 새로고침해도 유지)
  const [month, setMonthState] = useState(linkedMonth ?? (requestedMonth && months.includes(requestedMonth) ? requestedMonth : thisMonth));
  const [picked, setPicked] = useState<string | null>(() => linkedMonth ? linkedBooking!.date : requestedDate === undefined ? (month === thisMonth ? today : null) : requestedDate || null);
  // 예약 탭은 목록부터 보여 준다. 메일 속 링크처럼 주소로 예약·역제안을 받았을 때만 바로 상세를 연다
  const [focus, setFocus] = useState<Focus>(() =>
    linkedBooking ? { kind: "booking", id: linkedBooking.id }
      : requestedProposal && proposals.some((x) => x.id === requestedProposal) ? { kind: "proposal", id: requestedProposal } : null);
  const [tab, setTab] = useState<PanelId>(() => (focus ? "booking" : "day"));
  // 지난 날짜를 누르면 예약 탭의 지난 기록을 펼쳐 그날 기록만 본다
  const [pastDay, setPastDay] = useState<string | null>(null);
  const [pastOpen, setPastOpen] = useState(false);
  // 처음에는 전체 보기. 주소에 멘토링이 있으면 그 시트로 편성한다
  const [sheet, setSheet] = useState(() => (activeProject && (activeProject === PERSONAL_ID || editable.some((x) => x.id === activeProject)) ? activeProject : ""));
  // 달력에 기간을 칠할 회차 (멘토링을 바꾸면 그 멘토링의 기본 회차로 돌아간다)
  const [bandPick, setBandPick] = useState<{ sheet: string; no: number | null } | null>(null);
  const [draft, setDraft] = useState(() => new Map<string, AvailabilityChange>());
  const [result, setResult] = useState<FormState>({});
  const [saving, startSaving] = useTransition();
  const panelHeading = useRef<HTMLHeadingElement>(null);
  const panel = useRef<HTMLElement>(null);
  // 다음 렌더에서 할 일: 날짜를 골랐으면 읽기 순서만 넘기고, 예약을 열었으면 카드가 화면 밖일 때 보이게 한다
  const reveal = useRef<"day" | "panel" | null>(null);
  const overview = !sheet;
  const personalSheet = sheet === PERSONAL_ID;
  const active = overview ? OVERVIEW : personalSheet ? PERSONAL : lookOf(editable, sheet);
  const activeProjectData = !overview && !personalSheet ? editable.find((x) => x.id === sheet) : undefined;
  const plans = activeProjectData ? plansOf(activeProjectData) : [];
  // 기본: 오늘이 든 회차, 없으면 다음에 올 회차
  const defaultBand = plans.find((x) => x.from && x.until && x.from <= today && today <= x.until)?.no
    ?? plans.filter((x) => x.from && x.from > today).sort((a, b) => a.from!.localeCompare(b.from!))[0]?.no ?? null;
  const bandNo = bandPick?.sheet === sheet ? bandPick.no : defaultBand;
  const band = plans.find((x) => x.no === bandNo && x.from && x.until);
  const inBand = (date: string) => Boolean(band && band.from! <= date && date <= band.until!);
  // 날짜별 개인 일정 (시간순)
  const personalByDate = new Map<string, PersonalEvent[]>();
  for (const e of [...(personal ?? [])].sort(byPersonalTime)) personalByDate.set(e.date, [...(personalByDate.get(e.date) ?? []), e]);
  const syncUrl = (next: { m: string; date: string | null; proj: string; focus?: Focus }) => {
    const q = new URLSearchParams({ mentor, m: next.m, date: next.date ?? "" });
    if (next.proj) q.set("proj", next.proj);
    if (next.focus && next.focus.kind !== "personal") q.set(next.focus.kind, next.focus.id);
    window.history.replaceState(null, "", `/mentoring/admin?${q}${window.location.hash}`);
  };
  /** 날짜를 고르면 그날 일정 탭으로. 다른 날짜의 예약 상세를 보고 있었으면 예약 탭은 목록으로 돌린다 */
  const choose = (date: string | null) => {
    if (date) {
      reveal.current = "day";
      setTab("day");
    }
    setPicked(date);
    let next = focus;
    if (date) {
      const sameDay = focus?.kind === "booking" ? bookingsOn(bookings, date).some((b) => b.id === focus.id)
        : focus?.kind === "personal" ? (personalByDate.get(date) ?? []).some((e) => e.id === focus.id)
        : true;
      if (!sameDay) next = null;
      setFocus(next);
    }
    syncUrl({ m: month, date, proj: active.id, focus: next });
  };
  /** 예약 탭의 그날 예약에서 고르기: 화면은 움직이지 않는다 */
  const pickDayBooking = (b: Booking) => {
    const next: Focus = { kind: "booking", id: b.id };
    setFocus(next);
    syncUrl({ m: month, date: picked, proj: active.id, focus: next });
  };
  const goMonth = (m: string) => {
    setMonthState(m);
    setPicked(null);
    setPastDay(null);
    syncUrl({ m, date: null, proj: active.id, focus });
  };
  /** 지난 날짜를 누르면 예약 탭의 지난 기록을 펼쳐 그날 기록만 보고, 다시 누르면 그 달 전체로 돌아간다 */
  const pickPastDay = (date: string) => {
    setPastDay(pastDay === date ? null : date);
    setPastOpen(true);
    setTab("booking");
    if (focus) clearFocus();
  };
  const pickSheet = (id: string) => {
    setSheet(id);
    syncUrl({ m: month, date: picked, proj: id, focus });
  };
  /** 예약 탭에 예약 상세를 연다. 다가오는 예약이면 달력도 그 날짜로 옮긴다 */
  const openBooking = (b: Booking) => {
    const jump = b.date >= today && months.includes(b.date.slice(0, 7));
    const m = jump ? b.date.slice(0, 7) : month;
    const date = jump ? b.date : picked;
    const next: Focus = { kind: "booking", id: b.id };
    reveal.current = "panel";
    setMonthState(m);
    setPicked(date);
    setFocus(next);
    setTab("booking");
    syncUrl({ m, date, proj: active.id, focus: next });
  };
  /** 예약 탭에 개인 일정 상세를 연다 (저장한 뒤, 시간표·목록에서 누를 때) */
  const openPersonal = (id: string, date: string) => {
    const m = months.includes(date.slice(0, 7)) ? date.slice(0, 7) : month;
    const next: Focus = { kind: "personal", id };
    reveal.current = "panel";
    setMonthState(m);
    setPicked(date);
    setFocus(next);
    setTab("booking");
    // 저장 직후에는 주소를 건드리지 않는다 (같은 날짜면 주소가 그대로이고, 저장 뒤 새로 받는 화면을 덮지 않게)
    if (m !== month || date !== picked) syncUrl({ m, date, proj: active.id, focus: next });
  };
  const openProposal = (id: string) => {
    const next: Focus = { kind: "proposal", id };
    reveal.current = "panel";
    setFocus(next);
    setTab("booking");
    syncUrl({ m: month, date: picked, proj: active.id, focus: next });
  };
  const clearFocus = () => {
    setFocus(null);
    syncUrl({ m: month, date: picked, proj: active.id });
  };
  const index = months.indexOf(month);
  const previous = months[index - 1];
  const next = months[index + 1];
  const [visibleYear, visibleMonth] = month.split("-").map(Number);
  const firstWeekday = new Date(Date.UTC(visibleYear, visibleMonth - 1, 1)).getUTCDay();
  const dayCount = new Date(Date.UTC(visibleYear, visibleMonth, 0)).getUTCDate();
  const dates = Array.from({ length: dayCount }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
  // 개인 일정 시트는 지난 날짜도 열 수 있다 (끝난 일정을 이력에 올리거나 지난 일정을 적어 둘 때)
  const selected = picked && dates.includes(picked) && (picked >= today || sheet === PERSONAL_ID) ? picked : null;
  const dirty = draft.size > 0;

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const focusKey = focus ? `${focus.kind}-${focus.id}` : "";
  useEffect(() => {
    const target = reveal.current;
    const card = panel.current;
    if (!target || !card) return;
    reveal.current = null;
    // 날짜를 누를 때는 화면을 옮기지 않는다 (휴대폰에서 달력을 보다가 아래로 튀지 않게). 읽기 순서만 그날 일정으로 넘긴다
    if (target === "day") {
      panelHeading.current?.focus({ preventScroll: true });
      return;
    }
    const { top } = card.getBoundingClientRect();
    const headerBottom = document.getElementById("mentoring-site-header")?.getBoundingClientRect().bottom ?? 0;
    if (top < headerBottom || top > window.innerHeight - 220) card.scrollIntoView({ block: "start" });
  }, [selected, focusKey, tab]);

  const closeDay = () => {
    document.getElementById(`availability-day-${selected}`)?.focus();
    choose(null);
  };
  if (!visible) return null;

  const saved = new Map(availability.map((entry) => [availabilityKey(entry.date, entry.hour), entry]));
  const open = new Map(saved);
  const editedDates = new Set<string>();
  for (const [key, { date, hour, after }] of draft) {
    editedDates.add(date);
    if (after) open.set(key, { mentor, date, hour, ...after });
    else open.delete(key);
  }
  const busy = new Map<string, Booking>();
  // 칸마다 진행 중인 신청 수 (동시 신청 칸은 여러 명)
  const busyCount = new Map<string, number>();
  for (const booking of bookings) {
    if (booking.status === "requested" || booking.status === "confirmed") {
      const key = availabilityKey(booking.date, booking.hour);
      if (!busy.has(key)) busy.set(key, booking);
      busyCount.set(key, (busyCount.get(key) ?? 0) + 1);
    }
  }
  /** 자리가 남은 열린 칸인지 (1:1 칸은 신청이 없을 때만) */
  const hasRoom = (key: string) => (busyCount.get(key) ?? 0) < slotSeats(open.get(key));
  const projectById = new Map(projects.map((x) => [x.id, x]));
  const focusedBooking = focus?.kind === "booking" ? bookings.find((b) => b.id === focus.id) : undefined;
  const focusedProposal = focus?.kind === "proposal" ? proposals.find((x) => x.id === focus.id) : undefined;
  const focusedPersonal = focus?.kind === "personal" ? (personal ?? []).find((e) => e.id === focus.id) : undefined;
  // 처리할 일: 확인 대기 · 역제안 · 최종 안내 전 (확정됐지만 안내 메일을 아직 안 보낸 다가오는 예약)
  const byTime = (a: Booking, b: Booking) => a.date.localeCompare(b.date) || a.hour - b.hour;
  const todo: Todo = {
    pending: bookings.filter((b) => b.status === "requested").sort(byTime),
    proposals: proposals.filter((x) => x.status === "requested"),
    toNotify: bookings.filter((b) => b.status === "confirmed" && b.date >= today && !b.final_notified_at).sort(byTime),
  };
  const todoCount = todo.pending.length + todo.proposals.length + todo.toNotify.length + followUps.length;
  const busyTimes = new Set([...busy.values()].map((b) => `${b.date}-${b.hour}`));
  // 지난 기록: 거절·취소된 신청과 날짜가 지난 확정 예약 (최근 것부터)
  const past = bookings.filter((b) => b.status !== "requested" && (b.status !== "confirmed" || b.date < today)).sort((a, b) => byTime(b, a));
  // 보고 있는 달의 지난 기록과, 날짜별로 묶은 기록 (지난 날짜 칸에 표시)
  const monthPast = past.filter((b) => b.date.startsWith(month));
  const pastByDate = new Map<string, Booking[]>();
  for (const b of monthPast) pastByDate.set(b.date, [...(pastByDate.get(b.date) ?? []), b]);
  const shownPast = pastDay ? monthPast.filter((b) => b.date === pastDay) : monthPast;
  // 다가오는 예약: 확정되고 최종 안내까지 보낸 예약 (안내 전인 예약은 처리할 일에 있다)
  const upcoming = bookings.filter((b) => b.status === "confirmed" && b.date >= today && b.final_notified_at).sort(byTime);
  const focusLabel = focusedBooking
    ? `${focusedBooking.org} ${focusedBooking.name} · ${focusedBooking.status === "requested" ? "신청 확인" : focusedBooking.status === "confirmed" && focusedBooking.date >= today ? (focusedBooking.final_notified_at ? "안내 완료" : "최종 안내 전") : "기록"}`
    : focusedProposal ? `${focusedProposal.org} ${focusedProposal.name} · 역제안`
      : focusedPersonal ? `개인 일정 · ${focusedPersonal.title}` : "선택한 예약 없음";
  // 고른 날짜의 예약 (예약 탭 맨 위)
  const dayBookings = selected ? bookingsOn(bookings, selected) : [];
  // 개인 일정 시트: 그날 개인 일정도 예약 탭에 함께 둔다
  const dayPersonal = personalSheet && selected ? personalByDate.get(selected) ?? [] : [];
  const bookingHint = selected
    ? `${dateLabel(selected)} · ${[dayPersonal.length && `개인 일정 ${dayPersonal.length}건`, dayBookings.length && `예약 ${dayBookings.length}건`].filter(Boolean).join(" · ") || (personalSheet ? "일정 없음" : "예약 없음")}${focus ? ` · ${focusLabel}` : ""}`
    : focusLabel;
  // 예약 탭 숫자는 처리할 일 수 (진한 색: 내가 처리할 것)
  const panelTabs: { id: PanelId; label: string; count: number; tone: string }[] = [
    { id: "day", label: selected ? `${Number(selected.slice(8))}일 일정` : "일정", count: 0, tone: "" },
    { id: "booking", label: "예약", count: todoCount, tone: "bg-planet-ink text-white" },
  ];
  const detail = Boolean(focusedBooking || focusedProposal || focusedPersonal);
  // 개인 일정 시간표: 같은 시간의 예약·열린 시간을 보여 준다
  const othersOn = (date: string) => {
    const m = new Map<number, string>();
    for (const hour of SLOT_HOURS) {
      const key = availabilityKey(date, hour);
      const b = busy.get(key);
      const slot = open.get(key);
      if (b) m.set(hour, `예약 · ${b.name}`);
      else if (slot) m.set(hour, `열림 · ${lookOf(projects, slot.project).name}`);
    }
    return m;
  };

  function edit(date: string, changes: SlotEdit[]) {
    setResult({});
    setDraft((current) => {
      const nextDraft = new Map(current);
      for (const { hour, after } of changes) {
        const key = availabilityKey(date, hour);
        const existing = current.get(key);
        const before = existing ? existing.before : availabilitySettings(saved.get(key));
        if (sameAvailability(before, after)) nextDraft.delete(key);
        else nextDraft.set(key, { date, hour, before, after });
      }
      return nextDraft;
    });
  }

  function save() {
    if (!dirty || saving) return;
    setResult({});
    startSaving(async () => {
      try {
        const state = await saveAvailability(mentor, [...draft.values()]);
        if (state.ok) setDraft(new Map());
        setResult(state);
      } catch {
        setResult({ error: "시간 편성을 저장하지 못했습니다. 다시 시도해 주세요." });
      }
    });
  }


  return (
    <section id="availability" aria-labelledby="availability-heading" className="scroll-mt-24">
      {/* 제목은 화면 읽기용으로만 둔다 (탭 이름 '일정'과 달력이 이미 알려 준다). 처리할 일은 아래 카드와 탭 숫자로 */}
      <h2 id="availability-heading" className="sr-only">{name} 멘토 일정 관리</h2>
      <div className="grid items-start gap-4 min-[840px]:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid min-w-0 gap-3">
        <div className="min-w-0 rounded-3xl border border-ink/10 bg-white p-3.5 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink/10 px-1 pb-4">
            <h3 className="text-3xl font-black leading-none tracking-tight tabular-nums sm:text-4xl">{monthLabel(month)}</h3>
            <nav aria-label="달력 월 이동" className="flex items-center gap-2">
              {month !== thisMonth && <button type="button" onClick={() => goMonth(thisMonth)} className="inline-flex min-h-10 items-center rounded-lg px-2 text-sm font-semibold text-planet-ink hover:bg-sky-0">이번 달</button>}
              {previous ? (
                <button type="button" onClick={() => goMonth(previous)} aria-label={`${monthLabel(previous)} 보기`} className={monthButton}><span aria-hidden="true">‹</span></button>
              ) : <span aria-hidden="true" className={`${monthButton} opacity-30`}>‹</span>}
              {next ? (
                <button type="button" onClick={() => goMonth(next)} aria-label={`${monthLabel(next)} 보기`} className={monthButton}><span aria-hidden="true">›</span></button>
              ) : <span aria-hidden="true" className={`${monthButton} opacity-30`}>›</span>}
            </nav>
          </div>

          <div className="relative mt-3 flex flex-wrap items-center gap-1.5 px-1">
            {[OVERVIEW, PERSONAL, ...editable.map((x) => lookOf(editable, x.id))].map((s) => {
              const on = s.id === active.id;
              return (
                <button
                  type="button"
                  key={s.id || "overview"}
                  onClick={() => pickSheet(s.id)}
                  aria-current={on ? "true" : undefined}
                  className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-xs font-bold transition-colors ${on ? `${s.tone.solid} text-white` : `${s.tone.soft} ${s.tone.text} hover:brightness-95`}`}
                >
                  <span aria-hidden="true" className={`size-2 rounded-full ${on ? "bg-white" : s.tone.solid}`} />
                  {s.name}
                </button>
              );
            })}
            <Satellite at={active.id || "overview"} track tone="#f5a524" />
          </div>
          {!overview && !personalSheet && (
            <p className="mt-3 px-1 text-xs leading-relaxed text-mute">
              날짜를 선택해 <b className={active.tone.text}>{active.name}</b> 시간을 편성하세요. 칸 아래 색은 열린 시간의 멘토링입니다.
            </p>
          )}
          <div className="mt-4 grid grid-cols-7 gap-1.5 text-center text-xs font-bold text-mute sm:gap-2.5">
            {WEEKDAYS.map((day, i) => <div key={day} className={i === 0 ? "text-[#a94949]" : i === 6 ? "text-planet-ink" : ""}>{day}</div>)}
          </div>
          <div data-fx="moon" className="mt-2 grid grid-cols-7 gap-1.5 sm:gap-2.5" aria-label={`${monthLabel(month)} 달력`}>
            {Array.from({ length: firstWeekday }, (_, i) => <div key={`empty-${i}`} aria-hidden="true" />)}
            {dates.map((date, i) => {
              const isPast = date < today;
              if (isPast && !personalSheet) {
                const records = pastByDate.get(date) ?? [];
                const held = records.filter((b) => b.status === "confirmed").length;
                const dropped = records.length - held;
                const mine = personalByDate.get(date)?.length ?? 0;
                if (!records.length) return (
                  <div key={date} className="flex min-h-12 min-w-0 flex-col justify-between rounded-lg bg-sky-0/55 p-1.5 text-sm tabular-nums text-mute/75 sm:min-h-16 sm:p-2">
                    {i + 1}
                    {mine > 0 && <span className="mt-1 self-start rounded-full bg-white px-1 text-[9px] font-bold text-[#283247]/70 sm:text-[11px]">개인 {mine}</span>}
                  </div>
                );
                const on = pastDay === date;
                return (
                  <button
                    type="button"
                    key={date}
                    onClick={() => pickPastDay(date)}
                    aria-pressed={on}
                    aria-label={`${dateLabel(date)} 지난 기록${held ? `, 진행 ${held}건` : ""}${dropped ? `, 취소·거절 ${dropped}건` : ""}`}
                    className={`flex min-h-12 min-w-0 flex-col justify-between rounded-lg border p-1 text-left tabular-nums transition-colors sm:min-h-16 sm:rounded-xl sm:p-2 ${on ? "border-ink/40 bg-sky-1 text-ink" : "border-transparent bg-sky-0/55 text-mute hover:border-ink/20 hover:bg-sky-0"}`}
                  >
                    <span className="text-sm font-bold sm:text-lg">{i + 1}</span>
                    <span className="mt-1 flex flex-wrap gap-0.5">
                      {held > 0 && <span className="rounded-full bg-white px-1 text-[9px] font-bold text-[#1d6a45] sm:text-[11px]">진행 {held}</span>}
                      {dropped > 0 && <span className="rounded-full bg-white px-1 text-[9px] font-bold text-mute sm:text-[11px]">취소 {dropped}</span>}
                      {mine > 0 && <span className="rounded-full bg-white px-1 text-[9px] font-bold text-[#283247]/70 sm:text-[11px]">개인 {mine}</span>}
                    </span>
                  </button>
                );
              }

              const daySlots = SLOT_HOURS.flatMap((hour) => open.get(availabilityKey(date, hour)) ?? []);
              const count = daySlots.filter((slot) => hasRoom(availabilityKey(date, slot.hour))).length;
              const booked = SLOT_HOURS.filter((hour) => busy.has(availabilityKey(date, hour))).length;
              const dayTones = [...new Set(daySlots.map((slot) => slot.project ?? ""))].map((id) => lookOf(projects, id || null));
              const edited = editedDates.has(date);
              const mine = personalByDate.get(date) ?? [];
              const isToday = date === today;
              const isSelected = date === selected;
              const label = isSelected ? "하루 접기" : overview ? "하루 보기" : personalSheet ? "개인 일정 보기" : "하루 열기";
              const appearance = isToday
                ? "holo relative isolate overflow-hidden border-ink/10 text-ink"
                : isSelected ? "border-planet-ink bg-sky-1 text-planet-ink"
                  : isPast ? "border-transparent bg-sky-0/55 text-mute hover:border-ink/20 hover:bg-sky-0"
                    : inBand(date) ? `${active.tone.ring} ${active.tone.soft} text-ink hover:brightness-95`
                    : "border-ink/10 bg-white text-ink hover:border-planet-ink hover:bg-sky-0";
              return (
                <button
                  type="button"
                  key={date}
                  id={`availability-day-${date}`}
                  onClick={() => choose(isSelected ? null : date)}
                  aria-current={isToday ? "date" : undefined}
                  aria-expanded={isSelected}
                  aria-controls="availability-times"
                  aria-label={`${dateLabel(date)}${isToday ? " 오늘" : ""}${inBand(date) ? ` ${band!.no}회차 기간` : ""} ${label}, ${edited ? `편성 ${count}개, 저장 전` : `예약 가능 ${count}개`}${booked ? `, 예약 ${booked}건` : ""}${mine.length ? `, 개인 일정 ${mine.length}개` : ""}`}
                  className={`flex min-h-12 min-w-0 flex-col justify-between rounded-lg border p-1 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-planet-ink sm:min-h-16 sm:rounded-xl sm:p-2 ${appearance} ${isToday && isSelected ? "ring-2 ring-planet-ink ring-offset-2" : ""}`}
                >
                  {isToday && <span aria-hidden="true" className="dots pointer-events-none absolute inset-0 -z-10 opacity-40" />}
                  <span className="flex flex-wrap items-baseline justify-between gap-x-1">
                    <span className="text-sm font-black tabular-nums sm:text-lg">{i + 1}</span>
                    {isToday && <span className="rounded-full bg-white/65 px-0.5 text-[9px] font-bold leading-tight text-planet-ink sm:px-1.5 sm:py-0.5 sm:text-[11px]">오늘</span>}
                    {edited && <span aria-hidden="true" className="size-1.5 self-center rounded-full bg-[#a65917]" />}
                  </span>
                  <span className="mt-1 flex flex-wrap items-baseline justify-between gap-x-1 gap-y-0.5">
                    {!personalSheet && count > 0 && <span className="text-[10px] font-bold tabular-nums text-mute sm:text-xs">{count}개</span>}
                    {!personalSheet && booked > 0 && <span className="rounded-full bg-[#edf8f1] px-1 text-[9px] font-bold tabular-nums text-[#1d6a45] sm:text-[11px]">예약 {booked}</span>}
                    {mine.length > 0 && (
                      personalSheet
                        ? <span className="block w-full truncate rounded bg-[#283247] px-1 text-[9px] font-bold text-white sm:text-[11px]">{mine[0].title}{mine.length > 1 ? ` 외 ${mine.length - 1}` : ""}</span>
                        : <span className="rounded-full bg-[#eceef3] px-1 text-[9px] font-bold tabular-nums text-[#283247] sm:text-[11px]">개인 {mine.length}</span>
                    )}
                  </span>
                  {!personalSheet && dayTones.length > 0 && (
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

        </div>

        {/* 오른쪽: 위는 탭 카드, 아래는 고른 멘토링 요약 (보기 전용, 접었다 폈다) */}
        <div className="grid min-w-0 content-start gap-3">
        {/* 탭으로 한 번에 하나만 (세로 자리를 아끼고 달력을 넓게) */}
        <section
          ref={panel}
          aria-label="일정 내용"
          className={`motion-surface min-w-0 scroll-mt-24 overflow-hidden ${tab === "day" && selected ? "motion-spectrum" : ""}`}
        >
          <div role="tablist" aria-label="일정 내용 고르기" className="relative flex gap-0.5 overflow-x-auto overflow-y-hidden border-b border-ink/10 bg-white/75 p-1 sm:gap-1 sm:p-1.5">
            {panelTabs.map(({ id, label, count, tone }) => {
              const on = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  id={`panel-tab-${id}`}
                  aria-selected={on}
                  aria-controls={`panel-${id}`}
                  onClick={() => setTab(id)}
                  className={`inline-flex min-h-10 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-xl px-1.5 text-[13px] font-bold transition-colors sm:px-3 sm:text-sm ${on ? "holo text-planet-ink" : "text-mute hover:bg-sky-1 hover:text-ink"}`}
                >
                  {label}
                  {count > 0 && <span className={`rounded-full px-1 py-0.5 text-[11px] leading-none sm:px-1.5 ${tone}`}>{count}</span>}
                </button>
              );
            })}
            <Satellite at={tab} track tone="var(--color-planet-ink)" />
          </div>
          {tab === "day" && <div
            id="panel-day"
            role="tabpanel"
            aria-labelledby="panel-tab-day"
            onKeyDown={(event) => {
              if (selected && event.key === "Escape" && !event.defaultPrevented) {
                event.preventDefault();
                closeDay();
              }
            }}
          >
            <div id="availability-times" className="flex items-center justify-between gap-3 border-b border-ink/10 bg-white/75 px-4 py-3 sm:px-5">
              <div>
                <h3 ref={panelHeading} id="availability-times-heading" tabIndex={-1} className="text-base font-black focus:outline-none">
                  {overview ? (selected ? `${dateLabel(selected)} 일정` : "한눈에 보기") : personalSheet ? (selected ? `${dateLabel(selected)} 개인 일정` : "개인 일정") : selected ? `${dateLabel(selected)} 시간 편성` : "시간 편성"}
                </h3>
                {selected && <p className="mt-0.5 text-xs font-semibold text-mute">{personalSheet ? <>09:00–22:00 · 멘토만 봅니다 · 저장하면 &lsquo;예약&rsquo; 탭에 열립니다</> : <>09:00–22:00 · 예약을 누르면 &lsquo;예약&rsquo; 탭에 열립니다</>}</p>}
              </div>
              {selected && <button type="button" aria-label={overview || personalSheet ? "하루 일정 닫기" : "시간 편성 닫기"} onClick={closeDay} className="grid size-10 shrink-0 place-items-center rounded-lg text-xl text-mute hover:bg-sky-1 hover:text-ink"><span aria-hidden="true">×</span></button>}
            </div>
            {personalSheet ? (
              selected ? (
                <PersonalDayGrid key={selected} mentor={mentor} date={selected} events={personalByDate.get(selected) ?? []} missing={personal === null} others={othersOn(selected)} onSaved={(id) => openPersonal(id, selected)} onOpen={(id) => openPersonal(id, selected)} />
              ) : (
                <PersonalUpcoming events={[...(personal ?? [])].sort(byPersonalTime)} today={today} missing={personal === null} records={records} onPick={(e) => openPersonal(e.id, e.date)} />
              )
            ) : overview ? (
              selected ? (
                <DayOverview date={selected} open={open} busy={busy} busyCount={busyCount} bookings={bookings} personal={personalByDate.get(selected) ?? []} projects={projects} saving={saving} focusedId={focusedBooking?.id ?? (focus?.kind === "personal" ? focus.id : undefined)} onEdit={(changes) => edit(selected, changes)} onOpen={openBooking} onOpenPersonal={(id) => openPersonal(id, selected)} />
              ) : (
                <Summary today={today} open={open} bookings={bookings} hasRoom={hasRoom} projects={projects} editable={editable} onOpen={openBooking} />
              )
            ) : selected ? (
              <>
              <PersonalStrip events={personalByDate.get(selected) ?? []} />
              <DaySchedule date={selected} open={open} saved={saved} busy={busy} busyCount={busyCount} active={active} places={meetingPlaces(defaults.place)} projects={projects} saving={saving} onEdit={(changes) => edit(selected, changes)} onOpen={openBooking} />
              </>
            ) : (
              <p className="px-4 py-5 text-sm text-mute sm:px-5">달력에서 날짜를 선택하면 이곳에서 시간을 열고 진행 방식을 지정할 수 있습니다.</p>
            )}
          </div>}
            {/* 저장 줄: 하루 일정 탭에서, 또는 저장 안 한 편성이 있으면 어느 탭에서나 */}
            {((tab === "day" && !personalSheet) || dirty) && <div className="border-t border-ink/10 bg-white/85 p-3.5 sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p role="status" className="text-xs font-semibold text-mute">
                  {saving ? "저장 중…" : result.ok ? "시간 편성을 저장했습니다." : dirty ? `저장 전 · ${editedDates.size}일 ${draft.size}개 시간` : "저장할 변경사항이 없습니다."}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {dirty && <button type="button" disabled={saving} onClick={() => { setDraft(new Map()); setResult({}); }} className="min-h-10 rounded-lg border border-ink/15 bg-white px-3 text-xs font-bold text-mute hover:text-ink disabled:opacity-50">변경 취소</button>}
                  <button type="button" disabled={!dirty || saving} onClick={save} className="min-h-10 rounded-lg bg-planet-ink px-3 text-xs font-bold text-white hover:brightness-110 disabled:opacity-50">변경사항 저장</button>
                </div>
              </div>
              {result.error && <p role="alert" className="mt-2 text-xs font-semibold text-[#9a3030]">{result.error}</p>}
            </div>}

          {tab === "booking" && <div id="panel-booking" role="tabpanel" aria-labelledby="panel-tab-booking" className="bg-white/55 p-3.5 sm:p-4">
            {detail ? (
              <>
                {/* 상세: 목록으로 돌아가는 버튼, 같은 날 다른 예약, 처리 카드 */}
                <button type="button" onClick={clearFocus} className="mb-2 inline-flex min-h-9 items-center gap-1 rounded-full border border-ink/15 bg-white px-3 text-xs font-bold text-planet-ink hover:border-planet-ink">‹ 예약 목록</button>
                <p className="mb-3 text-xs font-semibold text-mute">{bookingHint}</p>
                {(dayPersonal.length > 0 || dayBookings.length > 0) && <div className="mb-3">
                {dayPersonal.length > 0 && (
                  <div className="mb-2">
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label={`${dateLabel(selected!)} 개인 일정`}>
                      {dayPersonal.map((e) => {
                        const on = focusedPersonal?.id === e.id;
                        return (
                          <button type="button" key={e.id} onClick={() => setFocus({ kind: "personal", id: e.id })} aria-pressed={on} className={`inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-full border px-3 text-xs font-bold transition-colors ${on ? "border-[#283247] bg-[#283247] text-white" : "border-ink/15 bg-white text-ink hover:border-[#283247]"}`}>
                            <span className="shrink-0 tabular-nums">{personalTimeLabel(e)}</span>
                            <span className="truncate">{e.title}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
                {dayBookings.length > 0 && (
                  <div className="flex flex-wrap gap-1.5" role="group" aria-label={`${dateLabel(selected!)} 예약`}>
                    {dayBookings.map((b) => {
                      const on = focusedBooking?.id === b.id;
                      const live = b.status === "requested" || b.status === "confirmed";
                      return (
                        <button
                          type="button"
                          key={b.id}
                          onClick={() => pickDayBooking(b)}
                          aria-pressed={on}
                          className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-bold transition-colors ${on ? "border-planet-ink bg-planet-ink text-white" : live ? "border-ink/15 bg-white text-ink hover:border-planet-ink" : "border-ink/10 bg-sky-0 text-mute line-through hover:border-ink/30"}`}
                        >
                          <span className="tabular-nums">{bookingStartLabel(b)}</span>
                          {b.name}
                          {b.status === "requested" && <span className={`rounded-full px-1 text-[10px] ${on ? "bg-white/20" : "bg-[#fff5e4] text-[#865510]"}`}>대기</span>}
                        </button>
                      );
                    })}
                  </div>
                )}
                </div>}
                {focusedPersonal ? (
                  <PersonalEventCard key={focusedPersonal.id} mentor={mentor} event={focusedPersonal} today={today} records={records} />
                ) : focusedBooking ? (
                  <BookingCard key={focusedBooking.id} b={focusedBooking} defaults={defaults} project={focusedBooking.project ? projectById.get(focusedBooking.project) : undefined} today={today} />
                ) : focusedProposal ? (
                  <ProposalCard key={focusedProposal.id} x={focusedProposal} busyTimes={busyTimes} today={today} project={focusedProposal.project ? projectById.get(focusedProposal.project) : undefined} />
                ) : null}
              </>
            ) : (
              <div className="space-y-5">
                {/* 고른 날짜의 예약 (있을 때만) */}
                {selected && (dayPersonal.length > 0 || dayBookings.length > 0) && (
                  <section aria-labelledby="list-day">
                    <h4 id="list-day" className="mb-2 text-xs font-black text-mute">{dateLabel(selected)} · {[dayPersonal.length && `개인 일정 ${dayPersonal.length}`, dayBookings.length && `예약 ${dayBookings.length}`].filter(Boolean).join(" · ")}</h4>
                {dayPersonal.length > 0 && (
                  <div className="mb-2">
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label={`${dateLabel(selected!)} 개인 일정`}>
                      {dayPersonal.map((e) => {
                        const on = focusedPersonal?.id === e.id;
                        return (
                          <button type="button" key={e.id} onClick={() => setFocus({ kind: "personal", id: e.id })} aria-pressed={on} className={`inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-full border px-3 text-xs font-bold transition-colors ${on ? "border-[#283247] bg-[#283247] text-white" : "border-ink/15 bg-white text-ink hover:border-[#283247]"}`}>
                            <span className="shrink-0 tabular-nums">{personalTimeLabel(e)}</span>
                            <span className="truncate">{e.title}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
                {dayBookings.length > 0 && (
                  <div className="flex flex-wrap gap-1.5" role="group" aria-label={`${dateLabel(selected!)} 예약`}>
                    {dayBookings.map((b) => {
                      const on = focusedBooking?.id === b.id;
                      const live = b.status === "requested" || b.status === "confirmed";
                      return (
                        <button
                          type="button"
                          key={b.id}
                          onClick={() => pickDayBooking(b)}
                          aria-pressed={on}
                          className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-bold transition-colors ${on ? "border-planet-ink bg-planet-ink text-white" : live ? "border-ink/15 bg-white text-ink hover:border-planet-ink" : "border-ink/10 bg-sky-0 text-mute line-through hover:border-ink/30"}`}
                        >
                          <span className="tabular-nums">{bookingStartLabel(b)}</span>
                          {b.name}
                          {b.status === "requested" && <span className={`rounded-full px-1 text-[10px] ${on ? "bg-white/20" : "bg-[#fff5e4] text-[#865510]"}`}>대기</span>}
                        </button>
                      );
                    })}
                  </div>
                )}
                  </section>
                )}
                <section aria-labelledby="list-todo">
                  <h4 id="list-todo" className="mb-1 flex items-center gap-1.5 text-sm font-black">
                    처리할 일
                    {todoCount > 0 && <span className="rounded-full bg-planet-ink px-1.5 py-0.5 text-[11px] leading-none text-white">{todoCount}</span>}
                  </h4>
                  {todoCount > 0 && <p className="mb-2 text-xs font-semibold text-mute">확인 대기 {todo.pending.length} · 역제안 {todo.proposals.length} · 최종 안내 전 {todo.toNotify.length}{followUps.length ? ` · 연락할 고객 ${followUps.length}` : ""}</p>}
                  <TodoList todo={todo} projects={projects} focusedId={focus?.id} onOpen={openBooking} onOpenProposal={openProposal} followUps={followUps} mentor={mentor} today={today} />
                </section>
                <section aria-labelledby="list-upcoming">
                  <h4 id="list-upcoming" className="mb-2 flex items-center gap-1.5 text-sm font-black">
                    다가오는 예약
                    {upcoming.length > 0 && <span className="rounded-full bg-sky-1 px-1.5 py-0.5 text-[11px] leading-none text-planet-ink">{upcoming.length}</span>}
                  </h4>
                  {upcoming.length ? (
                    <ul className="divide-y divide-ink/10 rounded-xl border border-ink/10 bg-white">
                      {upcoming.map((b) => (
                        <TodoRow key={b.id} when={whenLabel(b)} org={b.org} name={withSession(b)} tone={lookOf(projects, b.project)} badge="안내 완료" badgeClass="bg-[#e7f6ee] text-[#1d6a45]" onClick={() => openBooking(b)} />
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-mute">안내까지 마친 다가오는 예약이 없습니다.</p>
                  )}
                </section>
                <details open={pastOpen} onToggle={(event) => setPastOpen(event.currentTarget.open)} className="group rounded-xl border border-ink/10 bg-white/70">
                  <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 text-sm font-black [&::-webkit-details-marker]:hidden">
                    <span className="flex items-center gap-1.5">
                      지난 기록
                      <span className="text-xs font-semibold text-mute">{monthLabel(month)} {monthPast.length}건</span>
                    </span>
                    <Saturn size={22} />
                  </summary>
                  <div className="border-t border-ink/10 p-3">
                    <p className="mb-2 text-xs font-semibold text-mute">{pastDay ? `${dateLabel(pastDay)} 기록 ${shownPast.length}건` : "거절·취소된 신청과 지난 예약 · 달력의 지난 날짜를 누르면 그날만 봅니다"}</p>
                    {pastDay && <button type="button" onClick={() => setPastDay(null)} className="mb-2 text-xs font-bold text-planet-ink hover:text-ink">‹ {monthLabel(month)} 전체 보기</button>}
                    <PastList past={shownPast} projects={projects} focusedId={focusedBooking?.id} onOpen={openBooking} />
                  </div>
                </details>
              </div>
            )}
          </div>}
        </section>
        {activeProjectData && (
          <ProjectSummary
            project={activeProjectData}
            plans={plans}
            look={active}
            mentor={mentor}
            bookings={bookings}
            openSlots={[...open.values()].filter((slot) => slot.project === activeProjectData.id && slot.date >= today && hasRoom(availabilityKey(slot.date, slot.hour))).length}
            bandNo={band ? band.no : null}
            onBand={(no) => setBandPick({ sheet, no: no === bandNo ? null : no })}
            kit={inviteKits[activeProjectData.id]}
            mentorEmail={mentorEmail}
            mailReady={mailReady}
          />
        )}
        </div>
      </div>
    </section>
  );
}

function DaySchedule({ date, open, saved, busy, busyCount, active, places, projects, saving, onEdit, onOpen }: {
  date: string; open: Map<string, Avail>; saved: Map<string, Avail>; busy: Map<string, Booking>; busyCount: Map<string, number>;
  active: SheetLook; places: string[]; projects: Project[]; saving: boolean; onEdit: (changes: SlotEdit[]) => void; onOpen: (booking: Booking) => void;
}) {
  const keyFor = (hour: number) => availabilityKey(date, hour);
  const editableHours = SLOT_HOURS.filter((hour) => !busy.has(keyFor(hour)));
  const free = editableHours.filter((hour) => !open.has(keyFor(hour)));
  const onThisSheet = editableHours.filter((hour) => {
    const slot = open.get(keyFor(hour));
    return slot && (slot.project ?? "") === active.id;
  });
  const planned = plansOnDate(projects.find((p) => p.id === active.id), date);
  const defaults: AvailabilitySettings = {
    project: active.id || null,
    in_person: planned.some((p) => sessionModes(p).includes("in_person")),
    remote: planned.some((p) => sessionModes(p).includes("remote")),
  };
  const openEdit = (hour: number): SlotEdit => {
    const previous = availabilitySettings(saved.get(keyFor(hour)));
    return { hour, after: previous?.project === defaults.project ? previous : defaults };
  };

  return (
    <div className="@container bg-white/55 p-3.5 sm:p-4">
      <div className="flex flex-wrap gap-2">
        {free.length > 0 && (
          <button type="button" disabled={saving} onClick={() => onEdit(free.map(openEdit))} className={`min-h-9 rounded-lg px-3 text-xs font-bold text-white ${active.tone.solid} hover:brightness-110 disabled:opacity-50`}>남은 시간 모두 열기 · {active.name}</button>
        )}
        {onThisSheet.length > 0 && (
          <button type="button" disabled={saving} onClick={() => onEdit(onThisSheet.map((hour) => ({ hour, after: null })))} className="min-h-9 rounded-lg border border-ink/15 bg-white/90 px-3 text-xs font-bold text-mute hover:border-planet-ink hover:text-planet-ink disabled:opacity-50">{active.name} 시간 닫기</button>
        )}
      </div>
      <p className="mt-2 text-xs leading-relaxed text-mute"><b className={active.tone.text}>{active.name}</b> 시트의 시간과 방식을 편성하세요. 저장하면 멘티 화면에 반영됩니다.</p>
      <ul className="mt-3 grid grid-cols-2 gap-1.5 @min-[19rem]:grid-cols-3">
        {SLOT_HOURS.map((hour) => {
          const key = keyFor(hour);
          const slot = open.get(key);
          const availability = availabilitySettings(slot);
          const booking = busy.get(key);
          const look = availability ? lookOf(projects, availability.project) : active;
          const time = slotLabel(hour);
          const rosterWarning = slot && hiddenFromRoster(projects, slot);
          const capacity = slotSeats(slot);
          const split = slotSplit(slot?.split ?? 1);
          const people = busyCount.get(key) ?? 0;
          return (
            <li key={hour}>
              {booking ? (
                <button type="button" onClick={() => onOpen(booking)} title={`${booking.org} ${booking.name}`} aria-label={`${time} ${capacity > 1 ? `${split > 1 ? "1:1 나누기" : "그룹"} ${people}/${capacity}명` : `${booking.org} ${booking.name} ${booking.status === "confirmed" ? "확정" : "신청 대기"}`}, 처리하기`} className={`w-full rounded-lg border px-2 py-2 text-left transition-colors hover:border-planet-ink ${booking.status === "confirmed" ? "border-[#cae5d8] bg-[#edf8f1] text-[#1d6a45]" : "border-[#f0dfc1] bg-[#fff5e4] text-[#865510]"}`}>
                  <span className="block text-xs font-bold tabular-nums">{time}</span>
                  <span className="block truncate text-xs font-semibold">
                    {capacity > 1 ? `${slotFormatLabel({ capacity: slotCapacity(slot?.capacity ?? 1), split })} · ${people}/${capacity}명${people < capacity ? " · 모집 중" : " · 마감"}` : `${booking.status === "confirmed" ? "확정" : "신청 대기"} · ${booking.name}`}
                  </span>
                </button>
              ) : (
                <>
                  <button type="button" disabled={saving} data-fx={availability ? undefined : "moon"} onClick={() => onEdit([availability ? { hour, after: null } : openEdit(hour)])} aria-label={`${time} 예약 ${availability ? "닫기" : "열기"}`} className={`w-full rounded-lg border px-2 py-2 text-left transition-colors hover:border-planet-ink disabled:opacity-50 ${availability ? `border-transparent ${look.tone.solid} text-white hover:brightness-110` : "border-ink/10 bg-white text-mute hover:bg-sky-0"}`}>
                    <span className="block text-xs font-bold tabular-nums">{time}</span>
                    <span className="block truncate text-xs font-semibold">{availability ? look.name : "닫힘"}</span>
                  </button>
                  {availability && <MeetingModeCheckboxes hour={hour} modes={meetingModesFor(availability)} disabled={saving} onChange={(mode, enabled) => onEdit([{ hour, after: availabilitySettings({ ...availability, [mode]: enabled }) }])} />}
                  {availability?.in_person && places.length > 0 && (
                    <SlotPlaceField
                      hour={hour}
                      place={availability.place ?? ""}
                      places={places}
                      disabled={saving}
                      onChange={(x) => {
                        const { place: _p, ...rest } = availability;
                        void _p;
                        onEdit([{ hour, after: x ? { ...rest, place: x } : rest }]);
                      }}
                    />
                  )}
                  {availability && (
                    <SlotFormatField
                      hour={hour}
                      format={{ capacity: availability.capacity ?? 1, split: availability.split ?? 1 }}
                      disabled={saving}
                      onChange={({ capacity: n, split: k }) => {
                        const { capacity: _c, split: _s, ...rest } = availability;
                        void _c;
                        void _s;
                        onEdit([{ hour, after: { ...rest, ...(n > 1 ? { capacity: n } : {}), ...(k > 1 ? { split: k } : {}) } }]);
                      }}
                    />
                  )}
                  {rosterWarning && (
                    <p className="mt-1 rounded-md bg-[#fdecec] px-1.5 py-0.5 text-[10px] font-bold leading-snug text-[#b33d3d]">참가자에게 안 보임 · {rosterWarning}</p>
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

function plansOnDate(project: Project | undefined, date: string) {
  return (project?.plan ?? []).filter((p) => (!p.from || date >= p.from) && (!p.until || date <= p.until));
}

/** 회차 계획이 있는 멘토링 시트에서, 그 날짜 회차의 방식이 체크되지 않아 참가자에게 안 보이는 칸이면 필요한 방식 이름 */
function hiddenFromRoster(projects: Project[], slot: Avail): string | null {
  const project = projects.find((x) => x.id === slot.project);
  if (!project?.plan?.length) return null;
  const fits = plansOnDate(project, slot.date);
  if (!fits.length) return "회차 기간 밖의 날짜";
  return fits.some((p) => sessionModes(p).some((m) => slot[m])) ? null : `${[...new Set(fits.flatMap((p) => sessionModes(p)).map((m) => (m === "remote" ? "비대면" : "대면")))].join("/")} 체크 필요`;
}

/** 전체 보기 · 하루: 모든 멘토링의 시간과 예약. 예약을 누르면 처리 카드가 열리고, 멘토링 미지정 시간만 여기서 닫을 수 있다 */
/** 멘토링 색으로 줄을 칠한다: 왼쪽 띠는 진하게, 바탕은 옅게 */
const toneRow = (tone: SheetTone) => ({ borderLeft: `4px solid ${tone.hex}`, background: `${tone.hex}12` });

function DayOverview({ date, open, busy, busyCount, bookings, personal, projects, saving, focusedId, onEdit, onOpen, onOpenPersonal }: {
  date: string; open: Map<string, Avail>; busy: Map<string, Booking>; busyCount: Map<string, number>; bookings: Booking[]; personal: PersonalEvent[]; projects: Project[]; saving: boolean; focusedId?: string;
  onEdit: (changes: SlotEdit[]) => void; onOpen: (booking: Booking) => void; onOpenPersonal: (id: string) => void;
}) {
  const slotRows = SLOT_HOURS.flatMap((hour) => {
    const key = availabilityKey(date, hour);
    const slot = open.get(key);
    const booking = busy.get(key);
    // 1:1 나누기 칸은 신청마다 한 줄 (시작 시간 순)
    if (slotSplit(slot?.split ?? 1) > 1) {
      const parts = bookings
        .filter((b) => b.date === date && b.hour === hour && (b.status === "requested" || b.status === "confirmed"))
        .sort((a, b) => (a.minute ?? 0) - (b.minute ?? 0));
      if (parts.length) return parts.map((b) => ({ hour, slot, booking: b, rowKey: b.id }));
    }
    return slot || booking ? [{ hour, slot, booking, rowKey: String(hour) }] : [];
  });
  // 개인 일정도 같은 시간표에 시간순으로 끼워 넣는다 (하루 종일 일정은 맨 위)
  const minuteOf = (hm: string) => (hm ? Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5)) : -1);
  const rows = [
    ...slotRows.map((x) => ({ ...x, at: x.hour * 60 + (x.booking?.minute ?? 0), event: undefined as PersonalEvent | undefined })),
    ...personal.map((e) => ({ hour: -1, slot: undefined, booking: undefined, rowKey: `p-${e.id}`, at: minuteOf(e.start_time), event: e })),
  ].sort((a, b) => a.at - b.at || (a.event ? -1 : 0) - (b.event ? -1 : 0));
  if (!rows.length) return <p className="px-4 py-5 text-sm text-mute sm:px-5">이 날은 열린 시간이 없습니다. 시간을 열려면 위에서 멘토링 시트를 고르세요.</p>;
  return (
    <ul className="divide-y divide-ink/10 bg-white/55">
      {rows.map(({ hour, slot, booking, rowKey, event }) => {
        if (event) {
          return (
            <li key={rowKey}>
              <button type="button" onClick={() => onOpenPersonal(event.id)} aria-current={event.id === focusedId ? "true" : undefined} style={toneRow(PERSONAL_TONE)} className={`flex w-full items-start gap-3 px-4 py-2.5 text-left transition hover:brightness-95 sm:px-5 ${event.id === focusedId ? "ring-2 ring-inset ring-[#283247]/40" : ""}`}>
                <span className="w-12 shrink-0 pt-0.5 font-mono text-xs font-bold tabular-nums">{event.start_time || "종일"}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${PERSONAL_TONE.soft} ${PERSONAL_TONE.text}`}>
                      <span aria-hidden="true" className={`size-1.5 shrink-0 rounded-full ${PERSONAL_TONE.solid}`} />
                      개인 일정
                    </span>
                    {kindsOf(event).map(personalKindOf).map((k) => <span key={k.kind} className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${k.tone}`}>{k.label}</span>)}
                    <span className="text-[11px] font-semibold tabular-nums text-mute">{personalTimeLabel(event)}</span>
                  </span>
                  <span className="mt-1 block truncate text-sm font-bold">{event.title}</span>
                  {event.place && <span className="block truncate text-xs text-mute">{event.place}</span>}
                </span>
                <span className="shrink-0 self-center rounded-lg border border-ink/15 bg-white px-2.5 py-1.5 text-xs font-bold text-planet-ink">보기 ›</span>
              </button>
            </li>
          );
        }
        const look = lookOf(projects, booking?.project ?? slot?.project);
        const unassigned = !look.id;
        const content = (
          <>
            <span className="w-12 shrink-0 pt-0.5 font-mono text-xs font-bold tabular-nums">{booking ? bookingStartLabel(booking) : slotLabel(hour).slice(0, 5)}</span>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-1.5">
                <span className={`inline-flex max-w-full items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${look.tone.soft} ${look.tone.text}`}>
                  <span aria-hidden="true" className={`size-1.5 shrink-0 rounded-full ${look.tone.solid}`} />
                  <span className="truncate">{look.name}</span>
                </span>
                <span className="text-[11px] font-semibold text-mute">{booking?.meeting_mode && slotSeats(slot) === 1 ? (booking.meeting_mode === "remote" ? "비대면" : "대면") : modeName(slot)}</span>
                {slotSeats(slot) > 1 && (
                  <span className={`rounded-full bg-white/80 px-1.5 py-0.5 text-[10px] font-bold ${look.tone.text}`}>
                    {slotFormatLabel({ capacity: slotCapacity(slot?.capacity ?? 1), split: slotSplit(slot?.split ?? 1) })} · {busyCount.get(availabilityKey(date, hour)) ?? 0}/{slotSeats(slot)}명
                  </span>
                )}
                {slotPlace(slot) && (
                  <span className={`max-w-full truncate rounded-full bg-white/80 px-1.5 py-0.5 text-[10px] font-bold ${look.tone.text}`}>대면 · {slotPlace(slot)}</span>
                )}
              </span>
              {booking ? (
                <span className="mt-1 block text-sm">
                  <b>{booking.org}</b> <span className="text-mute">{booking.name}</span>
                  {booking.session_no ? <span className="text-mute"> · {booking.session_no}회차</span> : null}
                  <span className={`ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${booking.status === "confirmed" ? "bg-[#edf8f1] text-[#1d6a45]" : "bg-[#fff5e4] text-[#865510]"}`}>{booking.status === "confirmed" ? "확정" : "신청 대기"}</span>
                </span>
              ) : (
                <span className="mt-1 block text-xs font-semibold text-mute">{unassigned ? "멘티에게 보이지 않는 시간입니다" : "예약 가능"}</span>
              )}
            </span>
          </>
        );
        return (
          <li key={rowKey}>
            {booking ? (
              <button type="button" onClick={() => onOpen(booking)} aria-current={booking.id === focusedId ? "true" : undefined} style={toneRow(look.tone)} className={`flex w-full items-start gap-3 px-4 py-2.5 text-left transition hover:brightness-95 sm:px-5 ${booking.id === focusedId ? "ring-2 ring-inset ring-planet-ink/40" : ""}`}>
                {content}
                <span className="shrink-0 self-center rounded-lg border border-ink/15 bg-white px-2.5 py-1.5 text-xs font-bold text-planet-ink">{booking.status === "requested" ? "확인" : !booking.final_notified_at ? "안내" : "관리"} ›</span>
              </button>
            ) : (
              <div style={toneRow(look.tone)} className="flex items-start gap-3 px-4 py-2.5 sm:px-5">
                {content}
                {unassigned && (
                  <button type="button" disabled={saving} onClick={() => onEdit([{ hour, after: null }])} className="shrink-0 rounded-lg border border-ink/15 bg-white px-2.5 py-1.5 text-xs font-bold text-mute hover:border-planet-ink hover:text-planet-ink disabled:opacity-50">닫기</button>
                )}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

type Todo = { pending: Booking[]; proposals: Proposal[]; toNotify: Booking[] };

/** 그날 예약: 진행할 예약(신청·확정)을 먼저, 그 안에서 시간순. 거절·취소는 뒤로 */
function bookingsOn(bookings: Booking[], date: string) {
  const live = (b: Booking) => (b.status === "requested" || b.status === "confirmed" ? 0 : 1);
  return bookings.filter((b) => b.date === date).sort((a, b) => live(a) - live(b) || a.hour - b.hour);
}

const whenLabel = (b: { date: string; hour: number; minute?: number | null }) => `${dateLabel(b.date)} ${bookingStartLabel(b)}`;
const withSession = (b: Booking) => `${b.name}${b.session_no ? ` · ${b.session_no}회차` : ""}`;

/** 처리할 일: 확인 대기 → 역제안 → 최종 안내 전. 누르면 예약 탭 상세로 열린다 */
function TodoList({ todo, projects, focusedId, onOpen, onOpenProposal, followUps, mentor, today }: {
  todo: Todo; projects: Project[]; focusedId?: string; onOpen: (booking: Booking) => void; onOpenProposal: (id: string) => void; followUps: FollowUp[]; mentor: string; today: string;
}) {
  if (!todo.pending.length && !todo.proposals.length && !todo.toNotify.length && !followUps.length) {
    return <p className="rounded-xl bg-[#e7f6ee] px-3 py-2 text-sm font-semibold text-[#1d6a45]">✓ 확인할 신청, 역제안, 보낼 최종 안내, 연락할 고객이 없습니다.</p>;
  }
  return (
    <ul className="divide-y divide-ink/10 rounded-xl border border-ink/10 bg-white">
      {todo.pending.map((b) => (
        <TodoRow key={b.id} on={b.id === focusedId} when={whenLabel(b)} org={b.org} name={withSession(b)} tone={lookOf(projects, b.project)} badge="확인 대기" badgeClass="bg-[#fff5e4] text-[#865510]" onClick={() => onOpen(b)} />
      ))}
      {todo.proposals.map((x) => (
        <TodoRow key={x.id} on={x.id === focusedId} when={`후보 ${x.options.length}개`} org={x.org} name={x.name} tone={lookOf(projects, x.project)} badge="역제안" badgeClass="bg-[#f0e8ff] text-[#4f30b8]" onClick={() => onOpenProposal(x.id)} />
      ))}
      {todo.toNotify.map((b) => (
        <TodoRow key={b.id} on={b.id === focusedId} when={whenLabel(b)} org={b.org} name={withSession(b)} tone={lookOf(projects, b.project)} badge="최종 안내 전" badgeClass="bg-[#edf8f1] text-[#1d6a45]" onClick={() => onOpen(b)} />
      ))}
      {followUps.map((f) => (
        <li key={f.email}>
          {/* 고객 탭에서 그 고객을 연다 */}
          <Link href={`/mentoring/admin?mentor=${encodeURIComponent(mentor)}&tab=contacts&contact=${encodeURIComponent(f.email)}`} scroll={false} className="flex w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-sky-0">
            <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${f.kind === "org" ? "bg-[#4f30b8]" : "bg-planet-ink"}`} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm"><b>{f.org || f.name || f.email}</b> <span className="text-mute">{f.org ? f.name : ""}</span></span>
              <span className="block truncate text-xs font-semibold text-mute">
                <span className={`tabular-nums ${f.at < today ? "text-[#9a3030]" : ""}`}>{f.at < today ? `${dateLabel(f.at)} 지남` : "오늘"}</span>
                {f.text ? ` · ${f.text}` : ""}
              </span>
            </span>
            <span className="shrink-0 rounded-full bg-[#fdf0e6] px-1.5 py-0.5 text-[10px] font-bold text-[#9a4b14]">연락할 고객</span>
            <span aria-hidden="true" className="shrink-0 text-mute">›</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** 지난 기록: 누르면 예약 탭 상세로 그 기록을 본다 */
function PastList({ past, projects, focusedId, onOpen }: { past: Booking[]; projects: Project[]; focusedId?: string; onOpen: (booking: Booking) => void }) {
  if (!past.length) return <p className="text-sm text-mute">이 달의 지난 기록이 없습니다.</p>;
  return (
    <ul className="divide-y divide-ink/10 rounded-xl border border-ink/10 bg-white">
      {past.map((b) => (
        <TodoRow key={b.id} on={b.id === focusedId} when={whenLabel(b)} org={b.org} name={withSession(b)} tone={lookOf(projects, b.project)} badge={PAST_LABEL[b.status]} badgeClass="bg-sky-0 text-mute" onClick={() => onOpen(b)} />
      ))}
    </ul>
  );
}
const PAST_LABEL: Record<Booking["status"], string> = { requested: "신청", confirmed: "진행", declined: "거절", cancelled: "취소" };

/** 예약 목록 한 줄: 누르면 그 자리에 상세가 열린다 */
function TodoRow({ on, when, org, name, tone, badge, badgeClass, onClick }: { on?: boolean; when: string; org: string; name: string; tone: SheetLook; badge: string; badgeClass: string; onClick: () => void }) {
  return (
    <li>
      <button type="button" onClick={onClick} aria-current={on ? "true" : undefined} className={`flex w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-sky-0 ${on ? "bg-sky-1" : ""}`}>
        <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${tone.tone.solid}`} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm"><b>{org}</b> <span className="text-mute">{name}</span></span>
          <span className="block text-xs font-semibold tabular-nums text-mute">{when}</span>
        </span>
        <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${badgeClass}`}>{badge}</span>
        <span aria-hidden="true" className="shrink-0 text-mute">›</span>
      </button>
    </li>
  );
}

/** 회차 계획: 저장된 계획이 없거나 모자라면 회차 번호만 채운다 */
function plansOf(project: Project): SessionPlan[] {
  if (!hasOneOnOne(project)) return [];
  const saved = new Map((project.plan ?? []).map((x) => [x.no, x]));
  return Array.from({ length: Math.max(project.sessions, 0) }, (_, i) => saved.get(i + 1) ?? { no: i + 1, title: "", mode: "in_person" as const });
}
const shortDate = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8))}`;

const SUMMARY_FOLD_KEY = "mentoring:project-summary-folded";
const noSubscribe = () => () => {};

/** 일정 탭 오른쪽 아래: 고른 멘토링 요약. 보기 전용이고, 고치는 곳은 멘토링 탭 하나뿐이다 */
function ProjectSummary({ project, plans, look, mentor, bookings, openSlots, bandNo, onBand, kit, mentorEmail, mailReady }: {
  project: Project; plans: SessionPlan[]; look: SheetLook; mentor: string; bookings: Booking[]; openSlots: number; bandNo: number | null; onBand: (no: number) => void;
  kit?: InviteKit; mentorEmail: string; mailReady: boolean;
}) {
  // 안내 메일을 펼친 회차 (1회차는 처음 안내)
  const [mailNo, setMailNo] = useState<number | null>(null);
  // 접기·펴기: 이 기기에 기억해 둔다
  const storedFold = useSyncExternalStore(noSubscribe, () => localStorage.getItem(SUMMARY_FOLD_KEY) === "1", () => false);
  const [foldPick, setFoldPick] = useState<boolean | null>(null);
  const folded = foldPick ?? storedFold;
  const toggleFold = () => {
    const next = !folded;
    setFoldPick(next);
    try {
      localStorage.setItem(SUMMARY_FOLD_KEY, next ? "1" : "0");
    } catch {}
  };
  const teams = project.roster?.length ?? 0;
  const live = bookings.filter((b) => b.project === project.id && (b.status === "requested" || b.status === "confirmed"));
  // 명단이 있으면 명단에 있는 팀만 센다 (분모와 같은 기준)
  const members = new Set((project.roster ?? []).map((m) => m.email.toLowerCase()));
  const bookedIn = (no: number) => new Set(live.filter((b) => b.session_no === no && (!members.size || members.has(b.email.toLowerCase()))).map((b) => b.email.toLowerCase())).size;
  const settings = `/mentoring/admin?mentor=${encodeURIComponent(mentor)}&tab=projects&proj=${encodeURIComponent(project.id)}#project-${project.id}`;
  const sheet = `/mentoring/mentors/${mentor}?sheet=p-${project.id}`;
  return (
    <section aria-labelledby="project-summary-heading" className={`min-w-0 overflow-hidden rounded-3xl border border-ink/10 border-t-4 bg-white ${look.tone.line}`}>
      <div className={`flex flex-wrap items-start justify-between gap-2 px-4 pt-3.5 sm:px-5 ${folded ? "pb-3.5" : ""}`}>
        <button type="button" onClick={toggleFold} aria-expanded={!folded} aria-controls="project-summary-body" className="min-w-0 flex-1 text-left">
          <h3 id="project-summary-heading" className="flex items-center gap-1.5 text-base font-black">
            <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${look.tone.solid}`} />
            <span className="truncate">{project.name}</span>
            <Saturn size={20} />
            <span className="sr-only">{folded ? "펼치기" : "접기"}</span>
          </h3>
          <span className="mt-0.5 block text-xs font-semibold text-mute">
            {[plans.length && `팀당 ${plans.length}회차`, teams ? `참가 ${teams}팀` : "참가자 없음", `열린 시간 ${openSlots}개`].filter(Boolean).join(" · ")}
          </span>
        </button>
        <div className="flex shrink-0 gap-1.5">
          <a href={sheet} target="_blank" rel="noreferrer" className="inline-flex min-h-9 items-center rounded-full border border-ink/15 bg-white px-3 text-xs font-bold text-ink hover:border-planet-ink">시트 ↗</a>
          <Link href={settings} className="inline-flex min-h-9 items-center rounded-full bg-planet-ink px-3 text-xs font-bold text-white hover:brightness-110">설정 ›</Link>
        </div>
      </div>
      {folded ? null : plans.length > 0 ? (
        <div id="project-summary-body">
          <ul className="mt-3 divide-y divide-ink/10 border-t border-ink/10" aria-label="회차별 진행">
            {plans.map((x) => {
              const done = bookedIn(x.no);
              const on = x.no === bandNo;
              const dated = Boolean(x.from && x.until);
              const percent = teams ? Math.min(100, Math.round((done / teams) * 100)) : 0;
              return (
                <li key={x.no} className="flex items-stretch">
                  <button
                    type="button"
                    disabled={!dated}
                    onClick={() => onBand(x.no)}
                    aria-pressed={dated ? on : undefined}
                    className={`grid min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2.5 py-2 pl-4 pr-2 text-left sm:pl-5 ${on ? look.tone.soft : dated ? "hover:bg-sky-0" : ""}`}
                  >
                    <span className={`grid size-7 place-items-center rounded-full text-xs font-black ${on ? `${look.tone.solid} text-white` : "bg-sky-0 text-ink"}`}>{x.no}</span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-bold">{x.title || `${x.no}회차`}</span>
                      <span className="block text-xs font-semibold text-mute">{sessionModeLabel(x)}{dated ? ` · ${shortDate(x.from!)}–${shortDate(x.until!)}` : " · 기간 미정"}{x.place && sessionModes(x).includes("in_person") ? ` · ${x.place}` : ""}</span>
                      {x.note && <span className="mt-0.5 block whitespace-pre-line text-[11px] font-semibold text-[#6b4a0c]">📌 {x.note}</span>}
                    </span>
                    <span className="w-16 text-right">
                      <span className="block text-xs font-black tabular-nums">{teams ? `${done}/${teams}` : `${done}팀`}</span>
                      {teams > 0 && <span aria-hidden="true" className="mt-1 block h-1 overflow-hidden rounded-full bg-sky-1"><span className={`block h-full ${look.tone.solid}`} style={{ width: `${percent}%` }} /></span>}
                    </span>
                  </button>
                  {kit && (
                    <button
                      type="button"
                      onClick={() => setMailNo(mailNo === x.no ? null : x.no)}
                      aria-expanded={mailNo === x.no}
                      aria-label={`${x.no}회차 안내 메일 보내기`}
                      className={`flex shrink-0 items-center gap-1 px-3 text-xs font-bold sm:pr-5 ${mailNo === x.no ? "bg-planet-ink text-white" : `${on ? look.tone.soft : ""} text-planet-ink hover:bg-sky-0`}`}
                    >
                      <EnvelopeIcon className="size-4.5 shrink-0" />메일
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          {kit && mailNo !== null && (
            <div className="border-t border-ink/10 bg-sky-0/60 p-3.5 sm:p-4">
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-sm font-black">{mailNo === 1 ? "처음 안내 메일 (전체 회차)" : `${mailNo}회차 시작 안내 메일`}</p>
                <button type="button" onClick={() => setMailNo(null)} className="text-xs font-bold text-mute hover:text-ink">닫기</button>
              </div>
              <InvitePanel
                key={mailNo}
                embedded
                initialRound={mailNo}
                mailPassword={kit.password}
                projectId={project.id}
                projectName={project.name}
                sessions={project.sessions}
                path={`/mentoring/mentors/${project.mentor}?sheet=p-${project.id}`}
                people={kit.people}
                documents={kit.documents ?? null}
                mentor={project.mentor}
                mentorEmail={mentorEmail}
                mailReady={mailReady}
              />
            </div>
          )}
          <p className="border-t border-ink/10 px-4 py-2 text-[11px] font-semibold text-mute sm:px-5">회차를 누르면 달력에 그 기간이 칠해집니다 · 숫자는 신청·확정한 팀{kit ? " · ✉ 메일로 그 회차 안내를 보냅니다" : ""}</p>
        </div>
      ) : (
        <p id="project-summary-body" className="mt-2 px-4 pb-3.5 text-xs font-semibold text-mute sm:px-5">그룹 멘토링입니다. 그룹 편성은 멘토링 탭에서 합니다.</p>
      )}
    </section>
  );
}

/** 전체 보기 · 날짜를 고르기 전: 멘토링별 열린 시간·예약 수와 다가오는 예약 */
function Summary({ today, open, bookings, hasRoom, projects, editable, onOpen }: {
  today: string; open: Map<string, Avail>; bookings: Booking[]; hasRoom: (key: string) => boolean; projects: Project[]; editable: Project[]; onOpen: (booking: Booking) => void;
}) {
  const upcoming = bookings
    .filter((b) => (b.status === "requested" || b.status === "confirmed") && b.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date) || a.hour - b.hour);
  const free = [...open.values()].filter((slot) => slot.date >= today && hasRoom(availabilityKey(slot.date, slot.hour)));
  const unassigned = free.filter((slot) => !slot.project);
  return (
    <div className="space-y-4 bg-white/55 p-4 sm:p-5">
      {editable.length > 0 && (
        <ul className="grid gap-1.5">
          {editable.map((x) => {
            const look = lookOf(projects, x.id);
            const openCount = free.filter((slot) => slot.project === x.id).length;
            const booked = upcoming.filter((b) => b.project === x.id);
            const waiting = booked.filter((b) => b.status === "requested").length;
            return (
              <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink/10 bg-white px-3 py-2">
                <span className={`inline-flex min-w-0 items-center gap-1.5 text-sm font-black ${look.tone.text}`}>
                  <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${look.tone.solid}`} />
                  <span className="truncate">{x.name}</span>
                </span>
                <span className="text-xs font-semibold tabular-nums text-mute">
                  예약 가능 <b className="text-ink">{openCount}</b> · 예약 <b className="text-ink">{booked.length}</b>
                  {waiting > 0 && <span className="text-[#865510]"> (대기 {waiting})</span>}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {unassigned.length > 0 && (
        <p role="note" className="rounded-xl border border-[#f0dfc1] bg-[#fff5e4] px-3 py-2 text-xs font-semibold leading-relaxed text-[#865510]">
          멘토링이 지정되지 않은 열린 시간이 {unassigned.length}개 있습니다. 멘티에게 보이지 않으니 날짜를 눌러 닫거나, 멘토링 시트에서 다시 여세요.
        </p>
      )}
      <div>
        <h4 className="text-xs font-black text-mute">다가오는 예약</h4>
        {upcoming.length === 0 ? (
          <p className="mt-1.5 text-sm text-mute">아직 예약이 없습니다.</p>
        ) : (
          <ul className="mt-1.5 divide-y divide-ink/10 rounded-xl border border-ink/10 bg-white">
            {upcoming.slice(0, 12).map((b) => {
              const look = lookOf(projects, b.project);
              return (
                <li key={b.id}>
                  <button type="button" onClick={() => onOpen(b)} className="flex w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-sky-0">
                    <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${look.tone.solid}`} />
                    <span className="w-28 shrink-0 text-xs font-bold tabular-nums">{dateLabel(b.date)} {bookingStartLabel(b)}</span>
                    <span className="min-w-0 flex-1 truncate text-sm"><b>{b.org}</b> <span className="text-mute">{b.name}{b.session_no ? ` · ${b.session_no}회차` : ""}</span></span>
                    <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${b.status === "confirmed" ? "bg-[#edf8f1] text-[#1d6a45]" : "bg-[#fff5e4] text-[#865510]"}`}>{b.status === "confirmed" ? "확정" : "대기"}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {upcoming.length > 12 && <p className="mt-1.5 text-xs text-mute">외 {upcoming.length - 12}건은 달력에서 날짜를 눌러 확인하세요.</p>}
      </div>
    </div>
  );
}
