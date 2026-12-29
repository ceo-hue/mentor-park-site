import type { InquiryStatus } from "@/lib/mentoring/inquiries";
import type { EventDraft } from "@/lib/site/custom-events";
import type { SurveyMode } from "@/lib/site/overrides";
import type { SurveySummary } from "@/lib/site/survey";
import type { FormQuestion } from "@/lib/site/survey-form";
/**
 * 사이트 관리(/mentoring/site) 화면에 넘기는 값 (서버 data.ts가 만들고, 탭 화면들이 그린다).
 * 이 파일은 서버 전용 모듈을 불러오지 않는다.
 */
import type { Count, TrafficSummary, UserKind } from "@/lib/site/traffic";

/** 첫 탭(프로그램)이 사이트 관리의 처음 화면이다 (page.tsx). */
export const SITE_TABS = [
  ["events", "프로그램"],
  ["talk", "커뮤니티"],
  ["projects", "프로젝트 의뢰"],
  ["mentors", "멘토"],
  ["orgs", "기관"],
  ["companies", "기업"],
  ["network", "연결"],
  ["support-ai", "지원사업 AI"],
  ["overview", "현황판"],
  ["traffic", "트래픽"],
  ["old", "개발 페이지"],
] as const;
/** PMF 쇼룸 관리는 메뉴에 두지 않고 개발 페이지에서 연다 */
export type SiteTab = (typeof SITE_TABS)[number][0] | "pmf";
/** 관리하는 내용이 보이는 광장 화면 */
export const PLAZA_OF: Partial<Record<SiteTab, string>> = { events: "event", talk: "talk", mentors: "mentor", "support-ai": "support" };
export const isSiteTab = (x: unknown): x is SiteTab => x === "pmf" || SITE_TABS.some(([id]) => id === x);

/** 트래픽 기간 (오늘 포함 며칠) */
export const PERIODS = [1, 7, 30] as const;
export type Period = (typeof PERIODS)[number];

/** 방문 기록의 사람 한 명을 화면에 보일 이름 */
export type PersonLabel = {
  key: string;
  kind: UserKind;
  /** 멘토 이름 · 기업 이름 · "방문자 ab12cd" */
  name: string;
  /** 한 줄 설명: "멘토" · 이메일 · "로그인하지 않음" */
  sub: string;
  /** 누르면 갈 곳 (멘토 관리페이지, 기업 탭의 그 기업) */
  href?: string;
};

export type DayCount = { date: string } & Count;

export type OverviewEvent = { slug: string; name: string; date: string; status: string; kind: "soon" | "today" | "done"; hidden: boolean };

export type OverviewData = {
  today: string;
  /** 방문 기록 표가 있는지 (site_admin.sql 실행 전이면 false) */
  trafficReady: boolean;
  traffic: { today: Count; week: Count; month: Count; daily: DayCount[]; pages: ({ path: string } & Count)[]; referrers: { host: string; views: number }[] };
  mentors: { total: number; shown: number; hidden: number; loginReady: number };
  projects: { active: number; total: number; participants: number };
  bookings: { thisMonth: number; pending: number; upcoming: number; done: number };
  companies: { total: number; withProfile: number };
  events: {
    total: number;
    upcoming: number;
    /** 가장 가까운 다가오는 행사 (숨긴 행사 빼고) */
    next: OverviewEvent | null;
    /** 다가오는 행사(가까운 날부터) 다음 지난 행사(최근부터), 4개까지 */
    list: OverviewEvent[];
  };
  /** 최근에 들어온 로그인 사용자 (멘토·기업·관리자) */
  recentPeople: { person: PersonLabel; last: string; views: number }[];
  /** 확인 대기 예약이 있는 멘토 */
  attention: { slug: string; name: string; pending: number; href: string }[];
};

export type TrafficData = {
  period: Period;
  today: string;
  trafficReady: boolean;
  summary: TrafficSummary;
  /** summary.users의 key → 보일 이름 */
  people: Record<string, PersonLabel>;
  /** ?user= 로 고른 사람의 방문 기록 (최근 것부터) */
  selected: {
    person: PersonLabel;
    visits: { at: string; path: string; referrer: string; device: string; country: string }[];
    /** 최근 30일 날짜별 페이지뷰 (방문 기록 달력) */
    daily: Record<string, number>;
  } | null;
  /** 이 기간에 들어온 예약 신청 (사람 흐름 옆에 따로 보인다) */
  bookingsInPeriod: number;
  /** 읽은 방문 기록이 많아 앞부분만 셌으면 true */
  capped: boolean;
};

export type MentorRow = {
  slug: string;
  name: string;
  title: string;
  photo: string;
  /** 멘토 소개 목록에서 숨겼는지 */
  hidden: boolean;
  /** 블랙리스트 딱지 (관리자에게만 보인다) */
  blacklist: boolean;
  /** 사이트 관리자 멘토인지 */
  siteAdmin: boolean;
  /** 관리자만 보는 연락처 ('내 채널' · 등록 정보 · 멘토진에 적은 값). 없으면 빈 글자 */
  contact: { email: string; phone: string };
  /** 개별 로그인 비밀번호가 설정되어 있는지 */
  loginReady: boolean;
  /** 비밀번호가 어디에 있는지: 사이트 관리에서 정함(site) · Vercel 설정(env) · 없음 (값은 없다) */
  password: { source: "site" | "env" | null; updatedAt: string | null; envName: string };
  /** 관리 화면에서 프로필을 고쳐 저장했는지 */
  profileEdited: boolean;
  projects: { active: number; total: number };
  bookings: { pending: number; confirmed: number; upcoming: number; done: number };
  /** 이 멘토가 함께하는 행사 수 */
  events: number;
  /** 마지막으로 사이트에 들어온 시각 (로그인한 채) */
  lastSeen: string | null;
  /** 최근 30일 멘토 소개 페이지 방문 */
  profileViews: Count;
};
export type MentorsData = { rows: MentorRow[]; settingsReady: boolean; trafficReady: boolean };

export type EventPerson = { slug: string; name: string; photo: string; /** 이 행사에서 잠깐 숨김 (멘토단만) */ paused?: boolean };
export type EventRow = {
  slug: string;
  /** 목록에 쓰는 한 줄 일시 (하루 행사는 시간까지, 여러 날 행사는 기간) */
  when: string;
  /** 사이트 관리에서 만든 행사면 편집 칸 (코드에 적힌 행사면 null) */
  custom: EventDraft | null;
  name: string;
  subtitle: string;
  date: string;
  start: string;
  end: string;
  poster: string;
  venue: string;
  status: { kind: "soon" | "today" | "done"; label: string };
  hidden: boolean;
  /** 멘토 목록 위 안내 마지막 날 (지금 적용 중인 값) */
  featuredUntil: string;
  /** 코드에 적힌 원래 값 */
  featuredDefault: string;
  /** 오늘 멘토 목록 위에 보이는지 */
  featuredNow: boolean;
  speakers: EventPerson[];
  mentors: EventPerson[];
  sessions: number;
  /** 최근 30일 행사 페이지 방문 */
  views: Count;
  /** 올린 설문 응답 요약 (없으면 null) */
  survey: SurveySummary | null;
  /** 지금 쓰는 설문 방식과 그 기본값 */
  surveyMode: SurveyMode;
  surveyModeDefault: SurveyMode;
  /** 코드에 구글 · 네이버 폼 링크가 있는지 */
  surveyLink: string | null;
  /** 사이트 설문 주소 */
  surveyPath: string;
  /** 사이트 설문 답 요약 (답을 둘 표가 아직 없으면 null). 종이 설문 답도 함께 센다 */
  live: SurveySummary | null;
  /** 실제 참석 인원 (적은 적이 없으면 null). 누가 언제 적었는지와 지난 기록 */
  attendance: { count: number | null; by: string; at: string; history: { count: number | null; by: string; at: string }[] } | null;
  /** 옮겨 적은 현장 종이 설문 (표가 없으면 null) */
  paper: { id: string; by: string; at: string }[] | null;
  /** 사이트 설문 질문 (종이 설문을 옮겨 적을 때 쓴다) */
  questions: FormQuestion[];
  /** 멘토 요청 티켓을 받는 행사면 티켓 수 · 마감일 · 들어온 요청 (요청을 못 읽었으면 list가 null) */
  requests: { total: number; until: string; list: EventRequestRow[] | null; /** 지금 요청을 받는 멘토단 (관리자가 매칭할 수 있는 멘토) */ crew: { slug: string; name: string }[] } | null;
  /** 이 프로그램 안의 멘토링 (멘토링 id) */
  mentorings: string[];
  /** 프로그램 현황을 보는 기관 담당자 */
  reporters: { name: string; email: string; org: string; title: string; at: string }[];
  /** 기관이 연 프로그램이면 그 기관 · 검토 상태 · 멘토 초대 (아니면 null) */
  org: {
    name: string;
    org: string;
    email: string;
    trusted: boolean;
    review: { status: "pending" | "approved" | "rejected"; at: string; by: string; note: string; editedAt: string } | null;
    invites: { mentor: string; name: string; role: "mentor" | "speaker"; status: "invited" | "accepted" | "declined" }[];
  } | null;
};
/** 행사 멘토 요청 한 건 (ticket은 고정 신청번호) */
export type EventRequestRow = {
  id: string;
  ticket: number;
  waitlist: boolean;
  position: number;
  version: number;
  history: import("@/lib/mentoring/inquiries").TicketLog[];
  released: { at: string; reason: string; waitlist: boolean } | null;
  name: string;
  organization: string;
  email: string;
  phone: string;
  message: string;
  mentor: string;
  mentorName: string;
  /** 요청받은 멘토가 지금 행사 멘토단에 없음 (중간에 빠짐) */
  outOfCrew: boolean;
  /** 요청이 들어올 때 적힌 행사 이름 (안내 메일 제목에 쓰인다) */
  eventName: string;
  status: InquiryStatus;
  created_at: string;
  /** 운영자가 취소해 다른 멘토를 다시 고르기를 기다림 (티켓은 잡아 둔다). mailed: 안내 메일 보낸 시각 */
  cancelled: { at: string; reason: string; mailed: string | null; quiet: boolean; mentorName: string } | null;
  /** 취소된 뒤 다시 고른 요청: 처음 멘토 이름 */
  movedFrom: string | null;
  /** 관리자가 지금 멘토를 직접 매칭함 (매칭 안내 메일을 다시 보낼 수 있다) */
  matched: boolean;
};
export type EventsData = { rows: EventRow[]; today: string; settingsReady: boolean; trafficReady: boolean; /** 연사 · 멘토로 고를 멘토 */ mentorOptions: { slug: string; name: string }[];
  /** 프로그램에 넣을 수 있는 멘토링 (진행 중이 먼저) */
  mentoringOptions: { id: string; name: string; mentorName: string; active: boolean }[] };

/** 사이트 관리 → 기관 탭 */
export type ApplicationRow = { kind: "mentor" | "org"; name: string; email: string; phone: string; org: string; title: string; note: string; at: string; done: { at: string; how: "approved" | "dismissed"; program: string } | null };
export type OrgPersonRow = {
  email: string;
  name: string;
  org: string;
  title: string;
  /** 보고 초대받은 프로그램 */
  programs: { slug: string; name: string }[];
  /** 담당자로 등록된 멘토링 (프로그램 초대로 들어간 것은 via에 프로그램 이름) */
  mentorings: { id: string; name: string; mentorName: string; via: string }[];
  /** 기관 계정 (프로그램을 직접 열 수 있다). 없으면 null */
  account: { trusted: boolean; at: string } | null;
  /** 이 기관이 연 프로그램 수 */
  opened: number;
};
export type OrgsData = { settingsReady: boolean; applications: ApplicationRow[]; people: OrgPersonRow[]; programOptions: { slug: string; name: string; done: boolean }[] };

export type CompanyRow = {
  /** 소문자 이메일 (기업 하나 = 이메일 하나) */
  email: string;
  company: string;
  person: string;
  title: string;
  phone: string;
  item: string;
  target: string;
  website: string;
  intro: string;
  /** 기업이 직접 기업 정보를 저장했는지 */
  profileSaved: boolean;
  /** 기업이 직접 마지막으로 저장한 때 */
  updatedAt: string;
  /** 관리자가 마지막으로 고친 때 (그 뒤 기업이 다시 저장했으면 null) */
  adminEditedAt: string | null;
  mentors: { slug: string; name: string }[];
  projects: { id: string; name: string; mentor: string }[];
  bookings: { confirmed: number; pending: number; upcoming: number; done: number };
  /** 그룹 멘토링 신청 (취소 제외) */
  groups: number;
  /** 마지막 활동 (예약·신청·명단 등록·정보 저장 중 가장 늦은 때) */
  lastActivity: string;
  /** 로그인한 채 마지막으로 들어온 시각 */
  lastSeen: string | null;
};
export type CompaniesData = { rows: CompanyRow[]; trafficReady: boolean };
