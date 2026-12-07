/**
 * 개인 일정: 멘토링 밖의 강의·중요한 일정을 일정 탭 달력에 함께 적어 둔다.
 * 멘토만 본다 (고객 예약 화면에는 보이지 않고, 예약 시간을 막지도 않는다).
 */
export type PersonalKind = "lecture" | "important" | "other";

export type PersonalEvent = {
  id: string;
  mentor: string;
  /** YYYY-MM-DD */
  date: string;
  /** HH:MM, 모르면 '' (하루 종일) */
  start_time: string;
  /** HH:MM, 모르면 '' */
  end_time: string;
  kind: PersonalKind;
  title: string;
  place: string;
  memo: string;
  created_at: string;
  updated_at: string;
};

export const PERSONAL_KINDS: { kind: PersonalKind; label: string; tone: string }[] = [
  { kind: "lecture", label: "강의", tone: "bg-[#e8ecf3] text-[#283247]" },
  { kind: "important", label: "중요", tone: "bg-[#fdecec] text-[#9a3030]" },
  { kind: "other", label: "기타", tone: "bg-sky-1 text-mute" },
];
export const personalKindOf = (kind: string) => PERSONAL_KINDS.find((k) => k.kind === kind) ?? PERSONAL_KINDS[2];
export const isPersonalKind = (kind: string): kind is PersonalKind => PERSONAL_KINDS.some((k) => k.kind === kind);

/** 한 멘토가 둘 수 있는 개인 일정 수 */
export const MAX_PERSONAL_EVENTS = 1000;

export const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
export const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** 하루 안에서: 시간 없는 일정(하루 종일)을 먼저, 그다음 시작 시간 순 */
export const byPersonalTime = (a: PersonalEvent, b: PersonalEvent) =>
  a.date.localeCompare(b.date) || (a.start_time || "").localeCompare(b.start_time || "") || a.created_at.localeCompare(b.created_at);

/** 09:00–11:00 · 09:00 · 하루 종일 */
export const personalTimeLabel = (e: Pick<PersonalEvent, "start_time" | "end_time">) =>
  e.start_time ? (e.end_time ? `${e.start_time}–${e.end_time}` : e.start_time) : "하루 종일";
