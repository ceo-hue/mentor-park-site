/** 문의함: 멘토링 요청(멘토 카드)과 프로젝트 문의(사이트 문의 페이지)를 한곳에 모은다 */
export type InquiryKind = "mentoring" | "project";
export type InquiryStatus = "requested" | "reviewed" | "done";
/** 프로젝트 문의에서만 받는 내용 */
/** 프로젝트 문의에서만 받는 내용 · 행사 멘토 요청(event: 행사 slug, ticket: 몇 번째 티켓, waitlist: 티켓이 다 나간 뒤) */
export type InquiryDetails = {
  stage?: string; topics?: string[]; link?: string; event?: string; eventName?: string; ticket?: number; waitlist?: boolean;
  /** 운영자가 취소한 행사 요청. 티켓은 그대로 잡아 두고, 같은 이메일로 다시 요청하면 그 티켓으로 멘토만 바꾼다 */
  cancelled?: EventCancel | null;
  /** 취소된 뒤 다시 고른 요청: 처음 멘토 (사이트 관리에 '멘토 바꿈'으로 보인다) */
  moved?: { from: string; at: string } | null;
};
/** 행사 요청 취소 기록 (mailed: 재신청 안내 메일을 보낸 시각, 못 보냈으면 null) */
export type EventCancel = { at: string; reason: string; mailed: string | null; mentor: string; /** 운영자가 메일 없이 옮김 (따로 안내함) */ quiet?: boolean };
/** 운영자가 취소해 다시 고르기를 기다리는 행사 요청 */
export const eventCancelled = (q: { details?: InquiryDetails | null }) => Boolean(q.details?.cancelled);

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

export const INQUIRY_KIND_LABEL: Record<InquiryKind, string> = { mentoring: "멘토링 요청", project: "프로젝트 문의" };
export const INQUIRY_STATUS_LABEL: Record<InquiryStatus, string> = { requested: "새 문의", reviewed: "확인함", done: "완료" };

export const INQUIRY_FIELDS = [
  { name: "name", label: "이름", type: "text", autoComplete: "name", maxLength: 60, required: true },
  { name: "organization", label: "소속 (회사·팀)", type: "text", autoComplete: "organization", maxLength: 100, required: false },
  { name: "email", label: "이메일", type: "email", autoComplete: "email", maxLength: 120, required: true },
  { name: "phone", label: "전화번호", type: "tel", autoComplete: "tel", maxLength: 30, required: true },
] as const;

/** 프로젝트 문의: 현재 단계 (하나만) */
export const PROJECT_STAGES = ["아이디어 단계", "고객 검증 중", "MVP 준비·개발 중", "투자 준비 중", "기타"] as const;
/** 프로젝트 문의: 관심 분야 (여러 개) */
export const PROJECT_TOPICS = ["PMF·고객 검증", "IR·투자 유치", "MVP·바이브 코딩", "사업계획서", "기타"] as const;

export const INQUIRY_MESSAGE_LIMIT = 2000;
/** 티켓이 다 나간 뒤 들어온 행사 요청에 붙는 메모 (앞 요청이 지워져 티켓을 받으면 지운다) */
export const WAITLIST_NOTE = "티켓이 모두 나간 뒤 들어온 요청입니다 (대기).";
/** 행사 요청을 지울 때 안내 메일에 적는 삭제 사유 */
export const CANCEL_REASON_LIMIT = 500;
/** 삭제 사유를 빠르게 고르는 예시 (누르면 글 칸에 들어가고, 고쳐 쓸 수 있다) */
export const CANCEL_REASONS = [
  "멘토단이 바뀌어 요청하신 멘토와의 멘토링이 어려워졌습니다.",
  "같은 분의 요청이 두 번 들어와 하나를 정리했습니다.",
  "멘토 일정이 바뀌어 이번 행사에서는 멘토링이 어렵습니다.",
  "신청 정보(연락처 · 소속)를 확인할 수 없어 정리했습니다.",
] as const;
export const INQUIRY_NOTE_LIMIT = 2000;
export const INQUIRY_LINK_LIMIT = 300;
