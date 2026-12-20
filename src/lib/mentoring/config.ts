import type { MailTexts } from "./mailText";
/** 멘토링 예약 설정 */

export const SCHEDULE_PASSWORD_MIN_LENGTH = 8;
export const SCHEDULE_PASSWORD_MAX_LENGTH = 128;

/** 09:00부터 22:00까지 1시간 단위의 시작 시각 */
export const SLOT_HOURS = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21] as const;

export const slotLabel = (hour: number) => `${String(hour).padStart(2, "0")}:00 ~ ${String(hour + 1).padStart(2, "0")}:00`;
const clock = (total: number) => `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
/** 시작 분·길이가 있는 시간: 1:1 나누기 칸이면 "14:30 ~ 15:00", 아니면 한 시간 */
export const timeLabel = (hour: number, minute = 0, minutes = 60) => `${clock(hour * 60 + minute)} ~ ${clock(hour * 60 + minute + minutes)}`;
/** 예약 시간 ("14:00 ~ 15:00" 또는 나눈 칸 "14:30 ~ 15:00") */
export const bookingTimeLabel = (b: { hour: number; minute?: number | null; minutes?: number | null }) => timeLabel(b.hour, b.minute ?? 0, b.minutes ?? 60);
/** 예약 시작 시각 "14:30" */
export const bookingStartLabel = (b: { hour: number; minute?: number | null }) => clock(b.hour * 60 + (b.minute ?? 0));

const DOW = ["일", "월", "화", "수", "목", "금", "토"];
/** "2026-12-08" → "12월 8일 (화)" */
export function dateLabel(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return `${m}월 ${d}일 (${DOW[dow]})`;
}

/** 한국 시간 기준 오늘 "YYYY-MM-DD" */
export function todayKST() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
}

/** 처음 열어 둘 시간 칸 (Supabase schema.sql과 같다). 개발용 임시 저장소에서만 쓴다 */
export const SEED_DATES = ["2026-12-04", "2026-12-08", "2026-12-15", "2026-12-16", "2026-12-18"];
export const SEED_HOURS = [14, 15, 16, 17] as const;

export const MEETING_MODES = ["in_person", "remote"] as const;
export type MeetingMode = (typeof MEETING_MODES)[number];
export const MEETING_MODE_LABEL: Record<MeetingMode, string> = { in_person: "대면", remote: "비대면" };
export const meetingModeLabel = (mode: MeetingMode | null) => mode ? MEETING_MODE_LABEL[mode] : "방식 협의";
export const isMeetingMode = (value: unknown): value is MeetingMode => value === "in_person" || value === "remote";
export const meetingModesFor = (options: Partial<Record<MeetingMode, boolean>>) => MEETING_MODES.filter((mode) => options[mode]);

export function allowsMeetingMode(options: Partial<Record<MeetingMode, boolean>>, mode: MeetingMode | null) {
  return mode ? options[mode] === true : meetingModesFor(options).length === 0;
}

export type BookingStatus = "requested" | "confirmed" | "declined" | "cancelled";
export const STATUS_LABEL: Record<BookingStatus, string> = {
  requested: "신청 접수 · 멘토 확인 중",
  confirmed: "예약 확정",
  declined: "일정 조정 필요",
  cancelled: "취소됨",
};

export type Booking = {
  id: string;
  token: string;
  mentor: string; // 멘토 slug
  date: string;
  hour: number;
  meeting_mode: MeetingMode | null;
  name: string;
  org: string;
  email: string;
  phone: string;
  message: string;
  status: BookingStatus;
  mentor_note: string;
  /** 대면: 멘토가 등록한 만날 장소 */
  meeting_place: string;
  /** 비대면: 멘토가 등록한 접속 링크 */
  meeting_link: string;
  /** 멘토링 일정으로 잡힌 예약이면 멘토링 id (기본 멘토링 일정이면 null) */
  project: string | null;
  /** 그 팀의 몇 회차인지 */
  session_no: number | null;
  /** 멘토가 회차 진행을 마쳤다고 체크했는지 */
  session_done: boolean;
  created_at: string;
  decided_at: string | null;
  /** 멘토가 '일정 최종 확인' 안내를 보낸 시각 (보내지 않았으면 null) */
  final_notified_at?: string | null;
  /** 이 예약으로 멘티에게 보낸 메일 기록 (오래된 것부터). 기록 열을 만들기 전 예약은 비어 있다 */
  mail_log?: MailLogEntry[] | null;
  /** 1:1 나누기 칸: 그 시간 안에서 시작하는 분 (0, 30 …). 없으면 정각 */
  minute?: number | null;
  /** 1:1 나누기 칸: 진행 길이(분). 없으면 60 */
  minutes?: number | null;
};

/** 멘티에게 보낸 메일 한 통의 기록 */
export type MailLogKind = "received" | "confirmed" | "declined" | "cancelled" | "updated" | "extra" | "group" | "group_changed" | "reminder";
/** sms: 같은 안내를 문자로도 보냈으면 true */
export type MailLogEntry = { at: string; kind: MailLogKind; subject: string; note?: string; sms?: boolean };
export const MAIL_LOG_LABEL: Record<MailLogKind, string> = {
  received: "신청 접수 안내",
  confirmed: "예약 확정 안내",
  declined: "다른 시간 요청 안내",
  cancelled: "예약 취소 안내",
  updated: "일정 최종 확인 안내",
  extra: "추가 안내",
  group: "그룹 신청 확정 안내",
  group_changed: "그룹 변경 안내",
  reminder: "전날 알림",
};

/** 멘토링: 팀마다 정해진 회차를 진행하고, 멘토가 끝나면 완료한다 */
export type ProjectStatus = "active" | "completed";
export type Project = {
  id: string;
  mentor: string;
  name: string;
  /** 팀(멘티)당 회차 수 */
  sessions: number;
  /** 시트·달력 색 번호 */
  color: number;
  status: ProjectStatus;
  /** 이 멘토링 시트를 여는 비밀번호 (해시) */
  password_hash: string;
  created_at: string;
  completed_at: string | null;
  /** 정해진 참가자 명단 (있으면 멘티가 이름을 골라 바로 신청한다). 연락처는 서버에서만 쓴다 */
  roster?: RosterEntry[] | null;
  /** 회차별 운영 계획 (방식·기간·내용) */
  plan?: SessionPlan[] | null;
  /** true면 신청 즉시 확정 */
  instant?: boolean | null;
  /** 시트 위에 보일 프로그램 소개 */
  intro?: string | null;
  /** 메일 종류별로 바꾼 문구 (없으면 기본 문구) */
  mail?: MailTexts | null;
  /** 진행 현황을 보는 기관 담당자. key로 담당자별 보고서 링크를 만든다 (서버 전용) */
  managers?: ProjectManager[] | null;
  /** 안내 메일에 넣을 시트 비밀번호 (서버 비밀값으로 암호화, 서버 전용). 없으면 메일에 넣지 않는다 */
  mail_password?: string | null;
  /** 1:1 회차 예약도 받는지 (false면 그룹 멘토링만). 예전 멘토링은 null = 받음 */
  one_on_one?: boolean | null;
  /** 그룹 방식. null이면 그룹 멘토링 없음 */
  group_mode?: GroupMode | null;
  groups?: ProjectGroup[] | null;
  /** 한 사람이 신청할 수 있는 그룹 수 (기본 1) */
  group_pick?: number | null;
  /** 멘토링 멘토단: 그룹마다 이 중에서 담당 멘토를 배정한다 */
  crew?: ProjectMentor[] | null;
  /** 참가 방식. roster: 명단에 있는 사람만 / open: 비밀번호를 아는 누구나 참가 등록 (명단에 자동 추가). null이면 joinModeOf 참고 */
  join_mode?: JoinMode | null;
};

export type JoinMode = "roster" | "open";
/** 참가 방식: 정하지 않은 예전 멘토링은 명단이 있으면 명단 전용, 없으면 공개 참가 */
export const joinModeOf = (p: Pick<Project, "join_mode" | "roster">): JoinMode => p.join_mode ?? (p.roster?.length ? "roster" : "open");
export const JOIN_MODE_LABEL: Record<JoinMode, string> = { roster: "명단 전용", open: "공개 참가" };

/* ---------- 그룹 멘토링 ---------- */

/** session: 그룹마다 날짜·시간이 정해진 한 번의 모임 / team: 멘토링 내내 같은 팀으로 진행 */
export type GroupMode = "session" | "team";
export const GROUP_MODE_LABEL: Record<GroupMode, string> = { session: "세션형", team: "팀형" };
export const GROUP_MODE_HINT: Record<GroupMode, string> = {
  session: "그룹마다 날짜·시간·장소가 정해진 모임입니다. 참가자는 원하는 시간대 그룹을 고릅니다.",
  team: "멘토링 내내 같은 그룹으로 진행합니다. 참가자는 들어갈 팀을 고릅니다.",
};
export const isGroupMode = (v: unknown): v is GroupMode => v === "session" || v === "team";
export const MAX_GROUPS = 30;
export const MAX_GROUP_CAPACITY = 200;
export type ProjectMentor = { id: string; name: string; org?: string; email?: string; phone?: string };
export type ProjectGroup = {
  id: string;
  /** 예: 그룹 A */
  name: string;
  /** 정원 */
  capacity: number;
  /** 담당 멘토 (멘토링 멘토단 id) */
  mentors: string[];
  /** 세션형: 날짜 YYYY-MM-DD, 시각 HH:MM */
  date?: string;
  start?: string;
  end?: string;
  mode?: MeetingMode;
  /** 대면 장소 또는 비대면 접속 링크 */
  place?: string;
  /** 참가자에게 보일 안내 (주제·준비물 등) */
  note?: string;
  /** 시간대 그룹이 속한 회차 번호. 없으면 멘토링 내내 함께하는 팀 */
  round?: number | null;
};
export type GroupSignupStatus = "confirmed" | "cancelled";
export type GroupSignup = {
  id: string;
  token: string;
  mentor: string;
  project: string;
  group_id: string;
  name: string;
  email: string;
  phone: string;
  company: string;
  item: string;
  status: GroupSignupStatus;
  mail_log?: MailLogEntry[] | null;
  created_at: string;
  cancelled_at?: string | null;
};
/** 멘토링이 그룹 멘토링을 쓰는지 */
export const hasGroups = (p: Pick<Project, "group_mode" | "groups">) => Boolean(p.group_mode && p.groups?.length);
/** 멘토링이 1:1 회차 예약을 받는지 */
export const hasOneOnOne = (p: Pick<Project, "one_on_one">) => p.one_on_one !== false;
/** 그룹 일정 한 줄: "12월 8일 (화) 14:00~16:00 · 대면" */
export function groupWhen(g: Pick<ProjectGroup, "date" | "start" | "end" | "mode">) {
  const time = g.start ? `${g.start}${g.end ? `~${g.end}` : ""}` : "";
  return [g.date ? dateLabel(g.date) : "", time, g.mode ? MEETING_MODE_LABEL[g.mode] : ""].filter(Boolean).join(" · ").replace(/ · (\d)/, " $1");
}
/** 다음 그룹 이름: 그룹 A, 그룹 B … Z 다음은 그룹 27 */
export const nextGroupName = (count: number) => `그룹 ${count < 26 ? String.fromCharCode(65 + count) : count + 1}`;

export type ProjectManager = { name: string; email: string; org?: string; title?: string; key: string; /** 프로그램 보고 초대로 들어온 담당자면 그 프로그램 (프로그램에서 빼면 함께 빠진다) */ program?: string };
/** 담당자 부르는 말: 이름 + 직책 + 님 (직책이 없으면 이름 + 님). 예: 양효정 팀장님 */
export const managerCall = (m: { name: string; title?: string | null }) => `${m.name}${m.title ? ` ${m.title}` : ""}님`;
export type RosterEntry = {
  name: string;
  email: string;
  phone: string;
  company?: string;
  item?: string;
  /** 참가자가 직접 등록했으면 true (공개 참가 신청·내 멘토링 참가) */
  self?: boolean;
  joined_at?: string;
};
export type SessionPlan = {
  no: number;
  title: string;
  /** 기본 방식 */
  mode: MeetingMode;
  /** 참가자가 고를 수 있는 방식 (예: 대면·비대면 둘 다). 없으면 mode 하나 */
  modes?: MeetingMode[] | null;
  /** 이 회차에 쓸 수 있는 날짜 범위 (YYYY-MM-DD, 둘 다 포함) */
  from?: string;
  until?: string;
  /** 멘토가 정한 대면 장소 (멘토의 장소 목록 중 하나). 없으면 장소가 여러 곳일 때 참가자가 고른다 */
  place?: string | null;
  /** 회차 안내·변경사항 (멘토가 직접 적는다). 신청 시트와 안내 메일의 회차 카드에 그대로 보인다 */
  note?: string | null;
  /** 진행 형태. 없으면 1:1 (예전 계획) */
  kind?: RoundKind | null;
  /** 그룹 회차의 그룹 방식: team = 멘토링 팀이 함께, slot = 이 회차에서 시간대 그룹을 고른다 */
  group_type?: RoundGroupType | null;
};
export type RoundKind = "one_on_one" | "group";
export type RoundGroupType = "team" | "slot";
export const ROUND_KIND_LABEL: Record<RoundKind, string> = { one_on_one: "1:1", group: "그룹" };
export const ROUND_GROUP_TYPE_LABEL: Record<RoundGroupType, string> = { team: "팀으로", slot: "이 회차 시간대 그룹" };
export const isGroupRound = (s: Pick<SessionPlan, "kind"> | null | undefined) => s?.kind === "group";
/** 회차마다 1:1 | 그룹을 정한 멘토링인지 (아니면 예전 방식: 1:1 받기 + 그룹 방식) */
export const usesRoundKinds = (p: Pick<Project, "plan">) => Boolean(p.plan?.some((x) => x.kind));
/** 1:1로 예약하는 회차 번호. 예전 방식이면 모든 회차 */
export function oneOnOneRoundNos(p: Pick<Project, "plan" | "sessions">) {
  const all = Array.from({ length: p.sessions }, (_, i) => i + 1);
  return usesRoundKinds(p) ? all.filter((no) => !isGroupRound(p.plan!.find((x) => x.no === no))) : all;
}
/** 참가자가 그룹을 고르는 묶음: 팀(멘토링 내내) + 시간대 그룹을 받는 회차마다 하나.
 *  예전 방식이면 모든 그룹이 한 묶음 (1인당 group_pick개) */
export type GroupSection = { key: string; round: number | null; title: string; word: string; pick: number; groupIds: string[] };
export function groupSections(p: Pick<Project, "plan" | "groups" | "group_mode" | "group_pick">): GroupSection[] {
  const groups = p.groups ?? [];
  if (!usesRoundKinds(p)) {
    return groups.length && p.group_mode ? [{ key: "all", round: null, title: "", word: p.group_mode === "team" ? "팀" : "그룹", pick: p.group_pick ?? 1, groupIds: groups.map((g) => g.id) }] : [];
  }
  const rounds = (p.plan ?? []).filter(isGroupRound).sort((a, b) => a.no - b.no);
  const out: GroupSection[] = [];
  const teamRounds = rounds.filter((r) => r.group_type !== "slot");
  const teams = groups.filter((g) => !g.round);
  if (teamRounds.length && teams.length) out.push({ key: "team", round: null, title: `${teamRounds.map((r) => r.no).join("·")}회차를 함께할 팀`, word: "팀", pick: p.group_pick ?? 1, groupIds: teams.map((g) => g.id) });
  for (const r of rounds.filter((x) => x.group_type === "slot")) {
    const mine = groups.filter((g) => g.round === r.no);
    if (mine.length) out.push({ key: `r${r.no}`, round: r.no, title: `${r.no}회차${r.title ? ` · ${r.title}` : ""}`, word: "그룹", pick: 1, groupIds: mine.map((g) => g.id) });
  }
  return out;
}
/** 회차 안내 글자 수 한도 */
export const SESSION_NOTE_MAX = 300;
/** 회차에서 고를 수 있는 방식 (기본 방식이 먼저) */
export const sessionModes = (s: Pick<SessionPlan, "mode" | "modes">): MeetingMode[] => {
  const extra = (s.modes ?? []).filter(isMeetingMode);
  return [s.mode, ...MEETING_MODES.filter((m) => m !== s.mode && extra.includes(m))];
};
/** 회차 방식 이름: "대면" 또는 "대면·비대면" */
export const sessionModeLabel = (s: Pick<SessionPlan, "mode" | "modes">) => sessionModes(s).map((m) => MEETING_MODE_LABEL[m]).join("·");
/** 시간 칸이 이 회차에 속하는지: 방식이 하나라도 맞고 날짜가 기간 안 */
export const slotFitsSession = (slot: { date: string; modes: MeetingMode[] }, s: SessionPlan) =>
  sessionModes(s).some((m) => slot.modes.includes(m)) && (!s.from || slot.date >= s.from) && (!s.until || slot.date <= s.until);
export const MAX_PROJECT_SESSIONS = 20;
/** 회차 계산: 같은 이메일을 한 팀으로 본다 */
export const teamKey = (email: string) => email.trim().toLowerCase();

/** 멘토가 멘토 관리에서 등록하는 진행 정보: 대면 장소, 비대면 접속 링크 */
export type MeetingDefaults = { place: string; link: string };
export const EMPTY_MEETING_DEFAULTS: MeetingDefaults = { place: "", link: "" };

/** 대면 장소는 여러 곳을 등록할 수 있다 (place에 한 줄에 하나씩 저장) */
export const MAX_MEETING_PLACES = 5;
export const meetingPlaces = (place: string) =>
  [...new Set(place.split("\n").map((x) => x.trim()).filter(Boolean))].slice(0, MAX_MEETING_PLACES);
/** 참가자가 고른 장소. 등록한 장소 목록에 없으면 첫 장소 */
/** 이 회차에서 쓸 수 있는 대면 장소: 멘토가 정한 장소가 목록에 있으면 그 하나, 아니면 목록 전체 */
export function sessionPlaces(place: string, plan: Pick<SessionPlan, "place"> | null | undefined) {
  const list = meetingPlaces(place);
  return plan?.place && list.includes(plan.place) ? [plan.place] : list;
}

export function pickMeetingPlace(place: string, picked: unknown) {
  const list = meetingPlaces(place);
  const want = typeof picked === "string" ? picked.trim() : "";
  return list.includes(want) ? want : (list[0] ?? "");
}

/** 접속 링크는 http(s) 주소만 받는다. 아니면 빈 문자열 */
export function safeMeetingLink(value: string) {
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : "";
  } catch {
    return "";
  }
}

/** 멘티의 역제안: 열린 시간이 맞지 않을 때 원하는 시간을 최대 3개 제안한다 */
export const MAX_PROPOSAL_OPTIONS = 3;
export type ProposalOption = { date: string; hour: number };
export type ProposalStatus = "requested" | "accepted" | "declined";
export const PROPOSAL_STATUS_LABEL: Record<ProposalStatus, string> = {
  requested: "역제안 접수 · 멘토 확인 중",
  accepted: "역제안 수락 · 예약 확정",
  declined: "역제안 조정 필요",
};
export type Proposal = {
  id: string;
  token: string;
  mentor: string;
  options: ProposalOption[];
  meeting_mode: MeetingMode | null;
  project: string | null;
  name: string;
  org: string;
  email: string;
  phone: string;
  message: string;
  status: ProposalStatus;
  mentor_note: string;
  /** 수락되면 만들어진 예약의 확인 링크 */
  booking_token: string | null;
  created_at: string;
  decided_at: string | null;
};

export type SlotState = "open" | "pending" | "booked";
/** capacity: 한 시간에 함께 신청할 수 있는 사람 수 (1이면 1:1), taken: 이미 신청한 사람 수 */
/** capacity: 받을 수 있는 사람 수 (그룹이면 동시 인원, 나누기면 나눈 칸 수). split: 1:1 나누기 칸 수 (1이면 나누지 않음). parts: 이미 잡힌 시작 분 */
export type Slot = { date: string; hour: number; state: SlotState; modes: MeetingMode[]; capacity: number; taken: number; split: number; parts: number[]; place?: string | null };

/** 멘토가 이 시간에 정한 대면 장소 (대면이 열린 칸만). 없으면 빈 문자열 */
export const slotPlace = (slot?: { in_person?: boolean | null; place?: string | null } | null) => (slot?.in_person && slot.place?.trim() ? slot.place.trim() : "");

/** 1:1 시간 나누기: 한 시간을 2·3·4칸으로 (30분·20분·15분씩) */
export const SPLIT_CHOICES = [2, 3, 4] as const;
export const slotSplit = (value: unknown) => {
  const n = Math.floor(Number(value));
  return (SPLIT_CHOICES as readonly number[]).includes(n) ? n : 1;
};
/** 나눈 칸의 시작 분들 (2칸이면 0·30) */
export const splitStarts = (split: number) => Array.from({ length: slotSplit(split) }, (_, i) => (i * 60) / slotSplit(split));

/** 동시 신청: 한 시간 칸에 함께 신청할 수 있는 최대 인원 */
export const MAX_SLOT_CAPACITY = 10;
export const slotCapacity = (value: unknown) => {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) ? Math.min(MAX_SLOT_CAPACITY, Math.max(1, n)) : 1;
};
