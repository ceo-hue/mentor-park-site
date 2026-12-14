import { nowKST, todayKST, type EventSession, type MentorEvent } from "@/content/events";

const DAYS = ["일", "월", "화", "수", "목", "금", "토"];

/** 2026-12-09 → 2026. 12. 09. (수) */
export function eventDate(date: string) {
  const [y, m, d] = date.split("-");
  const day = DAYS[new Date(`${date}T00:00:00Z`).getUTCDay()];
  return `${y}. ${m}. ${d}. (${day})`;
}

/** 여러 날 행사의 마지막 날 (하루짜리면 그날) */
export const lastDay = (e: Pick<MentorEvent, "date" | "until">) => (e.until && e.until > e.date ? e.until : e.date);

/** 일시 날짜: 하루면 그날, 여러 날이면 '첫날 – 마지막 날' */
export function eventDates(e: Pick<MentorEvent, "date" | "until">) {
  const last = lastDay(e);
  if (last === e.date) return eventDate(e.date);
  const [, m, d] = last.split("-");
  return `${eventDate(e.date)} – ${m}. ${d}. (${DAYS[new Date(`${last}T00:00:00Z`).getUTCDay()]})`;
}

/** 목록 · 안내에 쓰는 한 줄 일시: 하루 행사는 시간까지, 여러 날 행사는 기간만 */
export const eventWhen = (e: Pick<MentorEvent, "date" | "until" | "start" | "end">) => (lastDay(e) === e.date ? `${eventDate(e.date)} ${e.start}–${e.end}` : eventDates(e));

export type EventStatus = { kind: "soon" | "today" | "done"; label: string };

/** 행사까지 남은 날 (한국 시간 기준) */
export function eventStatus(e: MentorEvent, today = todayKST()): EventStatus {
  const last = lastDay(e);
  if (today === e.date && last === e.date) return { kind: "today", label: "오늘 진행" };
  if (today >= e.date && today <= last) return { kind: "today", label: `진행 중 · ~${Number(last.slice(5, 7))}.${last.slice(8)}` };
  if (today > last) return { kind: "done", label: "지난 행사" };
  const days = Math.round((Date.parse(`${e.date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  return { kind: "soon", label: `D-${days}` };
}

/** 행사 당일에 지금 진행 중인 순서 */
export function liveSession(e: MentorEvent, today = todayKST(), now = nowKST()): EventSession | null {
  if (today !== e.date) return null;
  return e.sessions.find((s) => s.start <= now && now < s.end) ?? null;
}
