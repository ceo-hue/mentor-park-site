/**
 * 개인 일정: 멘토링 밖의 강의·중요한 일정을 일정 탭 달력에 함께 적어 둔다.
 * 멘토만 본다 (고객 예약 화면에는 보이지 않고, 예약 시간을 막지도 않는다).
 */
export type PersonalKind = "lecture" | "mentoring" | "important" | "other";

export type PersonalEvent = {
  id: string;
  mentor: string;
  /** YYYY-MM-DD */
  date: string;
  /** HH:MM, 모르면 '' (하루 종일) */
  start_time: string;
  /** HH:MM, 모르면 '' */
  end_time: string;
  /** 대표 구분 (kinds의 첫 번째, 예전 기록 호환) */
  kind: PersonalKind;
  /** 구분 여러 개 (예: 강의 + 멘토링). 예전 기록은 없을 수 있다 → kindsOf */
  kinds?: PersonalKind[] | null;
  title: string;
  place: string;
  memo: string;
  created_at: string;
  updated_at: string;
};

export const PERSONAL_KINDS: { kind: PersonalKind; label: string; tone: string }[] = [
  { kind: "lecture", label: "강의", tone: "bg-[#e8ecf3] text-[#283247]" },
  { kind: "mentoring", label: "멘토링", tone: "bg-[#e5efff] text-[#204b83]" },
  { kind: "important", label: "중요", tone: "bg-[#fdecec] text-[#9a3030]" },
  { kind: "other", label: "기타", tone: "bg-sky-1 text-mute" },
];
export const personalKindOf = (kind: string) => PERSONAL_KINDS.find((k) => k.kind === kind) ?? PERSONAL_KINDS[3];
/** 일정의 구분들 (화면 순서대로). 예전 기록은 kind 하나 */
export const kindsOf = (e: Pick<PersonalEvent, "kind" | "kinds">): PersonalKind[] => {
  const list = e.kinds?.length ? e.kinds : [e.kind];
  return PERSONAL_KINDS.map((k) => k.kind).filter((k) => list.includes(k));
};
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

/** 끝난 일정인지: 지난 날짜이거나, 오늘이면서 끝(없으면 시작) 시간이 지났다. 하루 종일 일정은 다음 날부터 */
export function personalEnded(e: Pick<PersonalEvent, "date" | "start_time" | "end_time">, today: string, nowHm: string) {
  if (e.date < today) return true;
  if (e.date > today) return false;
  const until = e.end_time || e.start_time;
  return Boolean(until) && until <= nowHm;
}

/** 지금 한국 시각 HH:MM */
export const kstNowHm = () => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());
