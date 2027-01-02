import { gainLine } from "@/lib/support/gain";
import { getStatus, openUntil, openWord } from "../../support/catalog";
import { deadlineLabel, EMPTY, targetLine } from "../benefits";
import type { grantRows } from "../grantFilters";

type Row = ReturnType<typeof grantRows>[number];

/** 마감까지 남은 날, 또는 상시 모집 */
export function leftOf(r: Pick<Row, "item" | "undated">, minute: string) {
  const p = r.item.notice!, word = openWord(p);
  if (((p.semas && !p.semas.application) || (p.kocca && !p.kocca.time)) && p.end?.slice(0, 8) === minute.slice(0, 8)) return "오늘 마감 · 시간 확인";
  return word && !r.undated ? openUntil(word, p.end!, minute) : r.undated ? (/상\s*시/.test(p.period) ? "상시" : /수\s*시/.test(p.period) ? "수시" : "연중") : deadlineLabel(p.end, minute);
}
/** 받는 것 한 줄 */
export function gainOf({ item: { notice: p }, detail, label }: Row) {
  return (p!.official && p!.highlights && !p!.highlights.ai ? gainLine(p!.highlights, label) : p!.highlights?.terms[0] || p!.highlights?.items.join(" · ") || (detail === EMPTY && targetLine(p!) || detail)).replace(/^[①-⑳]\s*/, "");
}
/** 2027. 01. 28.까지 */
export const untilOf = (p: { end?: string; period: string }) => p.end ? `${p.end.slice(0, 4)}. ${p.end.slice(4, 6)}. ${p.end.slice(6, 8)}.까지` : "";
export const statusOf = (r: Row, minute: string) => getStatus(r.item.notice!, minute);
export const dayText = (d: string) => `${+d.slice(4, 6)}월 ${+d.slice(6, 8)}일`;
