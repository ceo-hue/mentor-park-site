/**
 * 프로필 활동 이력(기관 멘토링 이력 · 강의 이력)에 프로젝트·개인 일정을 올릴 때 쓰는 모양과 비교.
 * 화면과 서버가 같이 쓴다.
 */
import type { ProfileRecord } from "./profileData";

export type RecordKind = "mentoring" | "lecture";
export type RecordDraft = { date: string; org: string; program: string; role: string };
export const RECORD_KIND_LABEL: Record<RecordKind, string> = { mentoring: "기관 멘토링 이력", lecture: "강의 이력" };

const norm = (s: string) => s.replace(/\s+/g, "").toLowerCase();

/** 같은 이력인지: 프로그램 이름이 같고, 기관·날짜는 둘 다 적혀 있을 때만 비교한다 */
export function sameRecord(a: Pick<ProfileRecord, "date" | "org" | "program">, b: Pick<ProfileRecord, "date" | "org" | "program">) {
  if (norm(a.program) !== norm(b.program)) return false;
  if (a.org && b.org && norm(a.org) !== norm(b.org)) return false;
  if (a.date && b.date && norm(a.date) !== norm(b.date)) return false;
  return true;
}

/** 2026-11-05 → 2026.11 */
export const recordMonth = (date: string) => (/^\d{4}-\d{2}/.test(date) ? `${date.slice(0, 4)}.${date.slice(5, 7)}` : date);

/** 화면 표시용: 같은 프로그램(·기관)이 같은 해에 이미 이력에 있는지 */
export function inRecords(list: ProfileRecord[], draft: RecordDraft) {
  const year = Number(draft.date.match(/(19|20)\d{2}/)?.[0]) || null;
  return list.some((r) => sameRecord({ ...r, date: "" }, { ...draft, date: "" }) && (!year || !r.year || r.year === year));
}
