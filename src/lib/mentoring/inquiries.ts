import type { ProjectQuote } from "./quote";

/** 문의함: 멘토링 요청(멘토 카드)과 프로젝트 문의(사이트 문의 페이지)를 한곳에 모은다 */
export type InquiryKind = "mentoring" | "project";
export type InquiryStatus = "requested" | "reviewed" | "done";
export type TicketLog = {
  kind: "hold" | "move" | "release" | "promote" | "resend";
  at: string; by: string; mentor: string; reason?: string;
  mail?: "pending" | "sent" | "failed" | "skip";
};
export const PROJECT_MODES = ["자문형", "공동 실행형", "수행형"] as const;
export type ProjectMode = typeof PROJECT_MODES[number];
// 프로젝트 문의 원본은 운영 담당자에게 유지한다. 첫 멤버가 담당 멘토이며 빈 배열은 배정 해제다.
export const PROJECT_PHASES = ["팀 배정", "진행 중", "보류", "완료"] as const;
export const PROJECT_UPDATE_LIMIT = 500;
export type ProjectAssignment = {
  members:string[]; version:number; at:string;
  phase?:typeof PROJECT_PHASES[number];
  /** 의뢰인에게 보일 변경 종류와 각 멘토에게 현재 역할을 부여한 버전. 주소는 저장하지 않는다. */
  notice?:{change:"assigned"|"changed"|"progress"|"released"; since:Record<string,number>};
  update?:string;
};
/** ticket은 고정 신청번호. 좌석 배정과 대기 순번은 별도로 계산한다. */
export type InquiryDetails = {
  /** 로그인한 의뢰인의 워크스페이스 식별자. 연락용 이메일과 구분한다. */
  requester?: string;
  mode?: ProjectMode;
  recommendations?: string[];
  assignment?: ProjectAssignment;
  /** 운영팀과 의뢰인만 본다. 배정된 멘토에게는 금액을 보이지 않는다 */
  quote?: ProjectQuote;
  stage?: string; topics?: string[]; link?: string; event?: string; eventName?: string; ticket?: number; waitlist?: boolean;
  /** 기존 취소 목록은 멘토 변경 대기다. 최종 취소와 구별해 읽는다. */
  cancelled?: EventCancel | null;
  released?: { at: string; reason: string; waitlist: boolean };
  history?: TicketLog[];
  redoKey?: string;
  /** 이전 멘토의 메모는 새 멘토에게 공개하지 않는다. */
  previousNotes?: { mentor: string; note: string }[];
  moved?: { from: string; at: string } | null;
};
/** 행사 요청 취소 기록 (mailed: 재신청 안내 메일을 보낸 시각, 못 보냈으면 null) */
export type EventCancel = { at: string; reason: string; mailed: string | null; mentor: string; /** 운영자가 메일 없이 옮김 (따로 안내함) */ quiet?: boolean };
export type MentoringInquiry = {
  id: string;
  mentor: string;
  kind: InquiryKind;
  name: string;
  organization: string;
  email: string;
  phone: string;
  message: string;
  details?: InquiryDetails | null;
  /** 멘토만 보는 메모 */
  note?: string | null;
  status: InquiryStatus;
  created_at: string;
};

export type ProjectMailRecord = Pick<MentoringInquiry,"id"|"mentor"|"email"|"details"> & Partial<Pick<MentoringInquiry,"name"|"organization">>;
export type RequesterProject = Pick<MentoringInquiry,"id"|"kind"|"email"|"message"|"created_at"|"status"|"details">;
export type TeamProject = Pick<MentoringInquiry, "id" | "kind" | "status" | "details">;

export const INQUIRY_KIND_LABEL: Record<InquiryKind, string> = { mentoring: "멘토링 요청", project: "프로젝트 문의" };
export const INQUIRY_STATUS_LABEL: Record<InquiryStatus, string> = { requested: "새 문의", reviewed: "확인함", done: "완료" };

export const INQUIRY_FIELDS = [
  { name: "name", label: "이름", type: "text", autoComplete: "name", maxLength: 60, required: true },
  { name: "organization", label: "소속 (회사·팀)", type: "text", autoComplete: "organization", maxLength: 100, required: false },
  { name: "email", label: "이메일", type: "email", autoComplete: "email", maxLength: 120, required: true },
  { name: "phone", label: "전화번호", type: "tel", autoComplete: "tel", maxLength: 30, required: true },
] as const;

/** 프로젝트 문의: 현재 단계 (하나만) */
export const PROJECT_STAGES = ["아이디어 단계", "고객 검증 중", "MVP 준비·개발 중", "시장 진입·영업 중", "사업 확장 중", "투자 준비 중", "기타"] as const;
/** 프로젝트 문의: 관심 분야 (여러 개) */
export const PROJECT_TOPICS = ["법인 설립", "PMF·고객 검증", "MVP·바이브 코딩", "B2B 영업", "사업 제휴", "IR·투자 유치", "사업계획서", "기타"] as const;

export const INQUIRY_MESSAGE_LIMIT = 2000;
/** 티켓이 다 나간 뒤 들어온 행사 요청에 붙는 메모 (앞 요청이 지워져 티켓을 받으면 지운다) */
export const WAITLIST_NOTE = "티켓이 모두 나간 뒤 들어온 요청입니다 (대기).";
/** 변경 및 취소 사유 */
export const CANCEL_REASON_LIMIT = 500;
/** 처리 사유를 빠르게 고르는 예시 (누르면 글 칸에 들어가고, 고쳐 쓸 수 있다) */
export const CANCEL_REASONS = [
  "멘토단이 바뀌어 요청하신 멘토와의 멘토링이 어려워졌습니다.",
  "같은 분의 요청이 두 번 들어와 하나를 정리했습니다.",
  "멘토 일정이 바뀌어 이번 행사에서는 멘토링이 어렵습니다.",
  "신청 정보(연락처 · 소속)를 확인할 수 없어 정리했습니다.",
] as const;
/** 관리자가 다른 멘토를 직접 매칭할 때의 사유 예시 */
export const MATCH_REASONS = [
  "기존 멘토의 일정이 바뀌어 다른 멘토와 연결해 드립니다.",
  "요청하신 내용에 더 맞는 멘토와 연결해 드립니다.",
] as const;
export const INQUIRY_NOTE_LIMIT = 2000;
export const INQUIRY_LINK_LIMIT = 300;
