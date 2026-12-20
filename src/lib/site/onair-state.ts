import type { MentorEvent } from "@/content/events";
import { lastDay } from "@/app/mentoring/events/format";

export type PlazaState = "live" | "upcoming" | "past";

/** 광장에서 행사의 지금 상태: 멘토 요청을 받는 중이거나 행사 기간 안이면 live */
export function plazaState(e: Pick<MentorEvent, "date" | "until" | "tickets">, today: string, ticketsLeft: number | null): PlazaState {
  const requestOpen = Boolean(e.tickets && today <= e.tickets.until && ticketsLeft !== null && ticketsLeft > 0);
  if (requestOpen || (today >= e.date && today <= lastDay(e))) return "live";
  return e.date > today ? "upcoming" : "past";
}
