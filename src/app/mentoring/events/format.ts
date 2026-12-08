import { nowKST, todayKST, type EventSession, type MentorEvent } from "@/content/events";

const DAYS = ["일", "월", "화", "수", "목", "금", "토"];

/** 2026-12-09 → 2026. 12. 09. (수) */
export function eventDate(date: string) {
  const [y, m, d] = date.split("-");
  const day = DAYS[new Date(`${date}T00:00:00Z`).getUTCDay()];
  return `${y}. ${m}. ${d}. (${day})`;
}

export type EventStatus = { kind: "soon" | "today" | "done"; label: string };

/** 행사까지 남은 날 (한국 시간 기준) */
export function eventStatus(e: MentorEvent, today = todayKST()): EventStatus {
  if (today === e.date) return { kind: "today", label: "오늘 진행" };
  if (today > e.date) return { kind: "done", label: "지난 행사" };
  const days = Math.round((Date.parse(`${e.date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  return { kind: "soon", label: `D-${days}` };
}

/** 행사 당일에 지금 진행 중인 순서 */
export function liveSession(e: MentorEvent, today = todayKST(), now = nowKST()): EventSession | null {
  if (today !== e.date) return null;
  return e.sessions.find((s) => s.start <= now && now < s.end) ?? null;
}
