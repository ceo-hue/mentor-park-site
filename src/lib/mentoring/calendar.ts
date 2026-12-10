import { randomBytes, timingSafeEqual } from "node:crypto";
import { MEETING_MODE_LABEL, hasGroups, type Booking, type GroupSignup, type Project } from "./config";
import { kindsOf, personalKindOf, type PersonalEvent } from "./personal";

/**
 * 캘린더 연동: 멘토 일정을 아이폰·구글 캘린더가 구독하는 iCalendar(.ics) 피드로 만든다.
 * - 1:1 예약: 확정은 그대로, 신청 접수(멘토 확인 전)는 '확인 대기'로. 조정 필요·취소는 빠진다 (구독 캘린더에서도 사라진다)
 * - 그룹 일정: 날짜가 정해진 그룹 세션
 * - 개인 일정: 강의·중요 일정 등
 * 시간은 모두 한국 시간으로 적힌 것을 UTC로 바꿔 쓴다. 지난 일정은 90일 전까지만 넣는다.
 */

export const newCalendarKey = () => randomBytes(24).toString("base64url");
export const validCalendarKey = (key: string) => /^[A-Za-z0-9_-]{32}$/.test(key);
export const sameCalendarKey = (incoming: string, stored: string | null) =>
  Boolean(stored) && validCalendarKey(incoming) && incoming.length === stored!.length && timingSafeEqual(Buffer.from(incoming), Buffer.from(stored!));

/** 구독 주소 (https). 아이폰은 webcal://, 구글은 cid=로 감싸 쓴다 */
export const calendarPath = (mentor: string, key: string) => `/mentoring/calendar/${mentor}/${key}.ics`;
export const webcalUrl = (httpsUrl: string) => httpsUrl.replace(/^https?:\/\//, "webcal://");
export const googleCalendarUrl = (httpsUrl: string) => `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcalUrl(httpsUrl))}`;

const PAST_DAYS = 90;

/* ---------- iCalendar 글자 다루기 ---------- */

/** TEXT 값: 역슬래시·쌍반점·쉼표·줄바꿈을 규칙대로 */
export const icsText = (value: string) => value.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** 한 줄은 75바이트까지: 넘으면 줄을 바꾸고 공백 하나로 잇는다 (한글이 중간에서 잘리지 않게 글자 단위로) */
export function foldLine(line: string) {
  const out: string[] = [];
  let current = "";
  let bytes = 0;
  for (const ch of line) {
    const size = Buffer.byteLength(ch);
    const limit = out.length ? 74 : 75; // 이어지는 줄은 앞 공백 1바이트
    if (bytes + size > limit) {
      out.push(current);
      current = "";
      bytes = 0;
    }
    current += ch;
    bytes += size;
  }
  out.push(current);
  return out.join("\r\n ");
}

const pad = (n: number) => String(n).padStart(2, "0");
const stamp = (d: Date) => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
/** 한국 시간 날짜 + "HH:MM" → UTC 시각 */
export function kstToUtc(date: string, time: string) {
  const [y, m, d] = date.split("-").map(Number);
  const [h, min] = time.split(":").map(Number);
  return new Date(Date.UTC(y, m - 1, d, h - 9, min));
}
const dayValue = (date: string) => date.replace(/-/g, "");
function nextDay(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1));
  return `${next.getUTCFullYear()}${pad(next.getUTCMonth() + 1)}${pad(next.getUTCDate())}`;
}
const plusHour = (time: string) => {
  const [h, m] = time.split(":").map(Number);
  return `${pad(Math.min(h + 1, 23))}:${pad(h + 1 > 23 ? 59 : m)}`;
};

type CalEvent = {
  uid: string;
  title: string;
  date: string;
  /** 없으면 하루 종일 */
  start?: string;
  end?: string;
  location?: string;
  description?: string[];
  url?: string;
  tentative?: boolean;
  modified?: string | null;
  alarm?: boolean;
};

function eventLines(e: CalEvent, now: Date): string[] {
  const lines = ["BEGIN:VEVENT", `UID:${e.uid}`, `DTSTAMP:${stamp(now)}`];
  if (e.start) {
    lines.push(`DTSTART:${stamp(kstToUtc(e.date, e.start))}`, `DTEND:${stamp(kstToUtc(e.date, e.end && e.end > e.start ? e.end : plusHour(e.start)))}`);
  } else {
    lines.push(`DTSTART;VALUE=DATE:${dayValue(e.date)}`, `DTEND;VALUE=DATE:${nextDay(e.date)}`);
  }
  lines.push(`SUMMARY:${icsText(e.title)}`);
  if (e.location) lines.push(`LOCATION:${icsText(e.location)}`);
  const description = (e.description ?? []).filter(Boolean).join("\n");
  if (description) lines.push(`DESCRIPTION:${icsText(description)}`);
  if (e.url) lines.push(`URL:${e.url}`);
  lines.push(`STATUS:${e.tentative ? "TENTATIVE" : "CONFIRMED"}`, "TRANSP:OPAQUE");
  if (e.modified) {
    const t = new Date(e.modified);
    if (!Number.isNaN(t.getTime())) lines.push(`LAST-MODIFIED:${stamp(t)}`);
  }
  if (e.alarm && e.start) lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${icsText(e.title)}`, "TRIGGER:-PT30M", "END:VALARM");
  lines.push("END:VEVENT");
  return lines;
}

/* ---------- 멘토 일정 → 캘린더 일정 ---------- */

export type CalendarInput = {
  mentor: string;
  mentorName: string;
  /** 사이트 주소 (관리 화면 링크용) */
  site: string;
  bookings: Booking[];
  projects: Project[];
  groupSignups: GroupSignup[];
  personal: PersonalEvent[];
  now: Date;
};

function bookingEvent(b: Booking, project: Project | undefined, site: string): CalEvent {
  const who = `${b.name}${b.org ? ` (${b.org})` : ""}`;
  const what = project ? `${project.name}${b.session_no ? ` ${b.session_no}회차` : ""}` : "멘토링";
  const waiting = b.status === "requested";
  const place = b.meeting_mode === "in_person" ? b.meeting_place || "대면 (장소 미정)" : b.meeting_mode === "remote" ? "비대면" : "";
  const admin = `${site}/mentoring/admin?mentor=${b.mentor}&booking=${b.id}`;
  return {
    uid: `booking-${b.id}@onairplanet.com`,
    title: `${waiting ? "확인 대기 · " : ""}${what} · ${who}`,
    date: b.date,
    // 1:1 나누기 칸이면 그 시작 분과 길이로
    start: `${pad(b.hour + Math.floor(((b.minute ?? 0)) / 60))}:${pad((b.minute ?? 0) % 60)}`,
    end: `${pad(b.hour + Math.floor(((b.minute ?? 0) + (b.minutes ?? 60)) / 60))}:${pad(((b.minute ?? 0) + (b.minutes ?? 60)) % 60)}`,
    location: place,
    description: [
      waiting ? "아직 확정하지 않은 신청입니다. 관리 화면에서 확정해 주세요." : "",
      b.meeting_mode ? `방식: ${MEETING_MODE_LABEL[b.meeting_mode]}` : "방식: 협의",
      b.meeting_mode === "remote" && b.meeting_link ? `접속 링크: ${b.meeting_link}` : "",
      b.phone ? `연락처: ${b.phone}` : "",
      b.email ? `이메일: ${b.email}` : "",
      b.message ? `신청 내용: ${b.message.slice(0, 300)}` : "",
      `관리 화면: ${admin}`,
    ],
    url: admin,
    tentative: waiting,
    modified: b.decided_at ?? b.created_at,
    alarm: true,
  };
}

export function calendarEvents(input: CalendarInput): CalEvent[] {
  const from = new Date(input.now.getTime() - PAST_DAYS * 86400_000).toISOString().slice(0, 10);
  const projects = new Map(input.projects.map((p) => [p.id, p]));
  const events: CalEvent[] = [];

  for (const b of input.bookings) {
    if (b.mentor !== input.mentor || b.date < from) continue;
    if (b.status !== "confirmed" && b.status !== "requested") continue;
    events.push(bookingEvent(b, b.project ? projects.get(b.project) : undefined, input.site));
  }

  for (const p of input.projects) {
    if (p.mentor !== input.mentor || !hasGroups(p)) continue;
    for (const g of p.groups ?? []) {
      if (!g.date || g.date < from) continue;
      const count = input.groupSignups.filter((s) => s.project === p.id && s.group_id === g.id && s.status === "confirmed").length;
      events.push({
        uid: `group-${p.id}-${g.id}@onairplanet.com`,
        title: `${p.name} · ${g.name} (그룹)`,
        date: g.date,
        start: g.start || undefined,
        end: g.end || undefined,
        location: g.mode === "remote" ? "비대면" : g.place || "",
        description: [
          g.mode ? `방식: ${MEETING_MODE_LABEL[g.mode]}` : "",
          g.mode === "remote" && g.place ? `접속 링크: ${g.place}` : "",
          `신청 ${count}명 / 정원 ${g.capacity}명`,
          g.note ? `안내: ${g.note}` : "",
          `관리 화면: ${input.site}/mentoring/admin?mentor=${input.mentor}&tab=projects`,
        ],
        alarm: true,
      });
    }
  }

  for (const e of input.personal) {
    if (e.mentor !== input.mentor || e.date < from) continue;
    const kinds = kindsOf(e).map((k) => personalKindOf(k).label).join("·");
    events.push({
      uid: `personal-${e.id}@onairplanet.com`,
      title: `[${kinds}] ${e.title}`,
      date: e.date,
      start: e.start_time || undefined,
      end: e.end_time || undefined,
      location: e.place,
      description: [e.memo],
      modified: e.updated_at,
    });
  }

  return events.sort((a, b) => a.date.localeCompare(b.date) || (a.start ?? "").localeCompare(b.start ?? ""));
}

/** 구독 피드 전체 (.ics 본문) */
export function calendarFeed(input: CalendarInput) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//onairplanet//mentoring//KO",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${icsText(`멘토링 · ${input.mentorName}`)}`,
    "X-WR-TIMEZONE:Asia/Seoul",
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
    "X-PUBLISHED-TTL:PT1H",
    ...calendarEvents(input).flatMap((e) => eventLines(e, input.now)),
    "END:VCALENDAR",
  ];
  return lines.map(foldLine).join("\r\n") + "\r\n";
}
