import type { SurveySummary } from "./survey";
import type { OrgAccount } from "./org-programs";
/**
 * 사이트 관리에서 바꾸는 공개 설정 (코드에 적힌 멘토·행사 위에 덮어쓴다).
 * - 멘토: hidden이면 광장·행사·멘토 목록에서 빼고, 멘토 페이지를 닫고(그 멘토와 관리자만 본다) 새 신청·예약·행사 요청을 받지 않는다
 * - 행사: hidden이면 행사 페이지를 닫고 목록 위 안내에서 뺀다. featured_until로 안내 기간을 바꾼다
 * - 기업: 관리자가 기업 정보를 고친 때(admin_at)와, 그 전에 기업이 직접 저장한 때(company_at). 관리자가 고친 것을 '기업이 적음'으로 세지 않으려고 둔다
 * 이 파일은 서버 전용 모듈을 불러오지 않는다 (화면에서도 쓴다).
 */
import type { MentorEvent } from "@/content/events";
import { mentors as allMentors } from "@/content/mentors";
import type { CustomEventRecord } from "./custom-events";

export type SiteOverrideKind = "mentor" | "event" | "company";
/** 사이트 관리에서 올린 행사 포스터 (key "poster:<행사>", base64). 공개 설정을 읽을 때는 빼고 읽는다 */
export type StoredImage = { mime: string; data: string; size: number; at: string };
export const POSTER_KEY = "poster:";
export const posterKey = (slug: string) => `${POSTER_KEY}${slug}`;
/** 멘토 채널 배경 그림도 같은 방식으로 둔다 (kind "mentor", key "poster:mentor:<멘토>") — 공개 설정을 읽을 때 함께 빠진다 */
export const channelImageKey = (slug: string) => `${POSTER_KEY}mentor:${slug}`;
export type SiteOverrideData = { custom?: CustomEventRecord; image?: StoredImage; hidden?: boolean; featured_until?: string | null; admin_at?: string; company_at?: string | null; survey?: SurveySummary; survey_mode?: SurveyMode; attendance?: Attendance; /** 행사에서 잠깐 숨긴 멘토 (멘토단에는 남고, 다시 켜면 요청을 받는다) */ paused_mentors?: string[];
  /** 블랙리스트 멘토: 관리자에게만 딱지가 보이고, 풀기 전까지 늘 숨긴다 (공개 코드에 적지 않으려고 여기 둔다) */ blacklist?: boolean;
  /** 프로그램 안의 멘토링 (멘토링 id) */ mentorings?: string[];
  /** 프로그램 현황을 보는 기관 담당자 (운영자가 초대) */ reporters?: ProgramReporter[];
  /** 멘토 · 기관 가입 신청 (kind "company", key "apply:<종류>:<이메일>") */ application?: MemberApplication;
  /** 기관 계정 (kind "company", key "orgacct:<이메일>") */ org_account?: OrgAccount };

/** 프로그램 보고 담당자: 기관 워크스페이스에서 이 프로그램의 진행 현황을 본다 */
export type ProgramReporter = { name: string; email: string; org?: string; title?: string; at: string };
/** 가입 신청 한 건. done이면 처리함(승인 또는 넘김) */
export type MemberApplication = { kind: "mentor" | "org"; name: string; email: string; phone: string; org: string; title: string; note: string; at: string; done?: { at: string; how: "approved" | "dismissed"; program?: string } | null };
export const APPLY_KEY = "apply:";
export const applyKey = (kind: "mentor" | "org", email: string) => `${APPLY_KEY}${kind}:${email.trim().toLowerCase()}`;
/** 프로그램에 연결된 멘토링 id */
export const programMentoringsOf = (event: string, s: SiteSettings): string[] => s.events.get(event)?.mentorings ?? [];
/** 프로그램 보고 담당자 */
export const programReportersOf = (event: string, s: SiteSettings): ProgramReporter[] => s.events.get(event)?.reporters ?? [];

/** 행사 실제 참석 인원. 누가 언제 적었는지와 지난 기록을 함께 둔다 (by: 멘토 slug 또는 "admin") */
export type AttendanceEntry = { count: number | null; by: string; at: string };
export type Attendance = AttendanceEntry & { history?: AttendanceEntry[] };

/** 행사 설문 방식: 사이트에서 직접 받기(site) 또는 코드에 적은 구글 · 네이버 폼 링크(link) */
export type SurveyMode = "site" | "link";

/** 행사 설문 요약은 행사 설정과 같은 표에 key "survey:<행사>"로 둔다 (공개 화면 설정을 읽을 때는 빼고 읽는다) */
export const SURVEY_KEY = "survey:";
export const surveyKey = (slug: string) => `${SURVEY_KEY}${slug}`;
export type SiteOverride = { kind: SiteOverrideKind; key: string; data: SiteOverrideData; updated_at: string };

export type SiteSettings = { mentors: Map<string, SiteOverrideData>; events: Map<string, SiteOverrideData>; companies: Map<string, SiteOverrideData> };
export const EMPTY_SETTINGS: SiteSettings = { mentors: new Map(), events: new Map(), companies: new Map() };

export function settingsOf(rows: readonly SiteOverride[]): SiteSettings {
  const out: SiteSettings = { mentors: new Map(), events: new Map(), companies: new Map() };
  for (const r of rows) {
    const to = r.kind === "mentor" ? out.mentors : r.kind === "event" ? out.events : r.kind === "company" ? out.companies : null;
    to?.set(r.key, r.data ?? {});
  }
  return out;
}

/** 기업 정보를 마지막으로 저장한 것이 기업 자신인지 (관리자가 고친 뒤 기업이 다시 저장했으면 true) */
export function companyWroteLast(updatedAt: string, o: SiteOverrideData | undefined) {
  if (!o?.admin_at) return true;
  const saved = Date.parse(updatedAt);
  const admin = Date.parse(o.admin_at);
  return Number.isNaN(saved) || Number.isNaN(admin) ? true : saved > admin;
}

export const isDate = (x: unknown): x is string => typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x);

/** 목록 위 안내 마지막 날 (바꾼 값이 있으면 그 값) */
export const featuredUntilOf = (e: MentorEvent, s: SiteSettings) => {
  const v = s.events.get(e.slug)?.featured_until;
  return isDate(v) ? v : e.featuredUntil;
};
/** 바깥 설문 링크가 코드에 있으면 그것이 기본, 없으면 사이트 설문 */
export const defaultSurveyMode = (e: MentorEvent): SurveyMode => (e.wrapUp?.survey && e.wrapUp.surveyQr ? "link" : "site");
export const surveyModeOf = (e: MentorEvent, s: SiteSettings): SurveyMode => {
  const v = s.events.get(e.slug)?.survey_mode;
  if (v === "link" && e.wrapUp?.survey && e.wrapUp.surveyQr) return "link";
  return v === "site" ? "site" : defaultSurveyMode(e);
};
export const siteSurveyPath = (slug: string) => `/events/${encodeURIComponent(slug)}/survey`;

export const eventHidden = (slug: string, s: SiteSettings) => Boolean(s.events.get(slug)?.hidden);
/** 코드에서 처음부터 숨겨 둔 멘토 (사이트 관리에서 공개하면 hidden: false가 저장된다) */
const startsHidden = new Set(allMentors.filter((m) => m.hiddenByDefault).map((m) => m.slug));
export const mentorBlacklisted = (slug: string, s: SiteSettings) => Boolean(s.mentors.get(slug)?.blacklist);
export const mentorHidden = (slug: string, s: SiteSettings) => {
  const o = s.mentors.get(slug);
  if (o?.blacklist) return true;
  return typeof o?.hidden === "boolean" ? o.hidden : startsHidden.has(slug);
};
/** 이 행사에서 잠깐 숨긴 멘토 */
export const pausedMentorsOf = (event: string, s: SiteSettings): string[] => s.events.get(event)?.paused_mentors ?? [];
/** 이 행사 화면에 보이고 요청을 받는 멘토단 (사이트에서 숨긴 멘토 · 행사에서 잠깐 숨긴 멘토를 뺀다) */
export const openCrew = (e: Pick<MentorEvent, "slug" | "mentors">, s: SiteSettings) => {
  const paused = pausedMentorsOf(e.slug, s);
  return e.mentors.filter((m) => !paused.includes(m) && !mentorHidden(m, s));
};

