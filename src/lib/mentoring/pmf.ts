import type { History } from "./network";
/**
 * PMF 인터뷰 네트워크: 참여에 동의한 멘토·멘티끼리 서로의 경력과 아이템을 보고
 * 시장성 확인(PMF) 인터뷰를 요청한다. 멘토가 관리하지 않는 부가 기능이다.
 * - 참여하면 이름·회사·경력·아이템 등 프로필이 다른 참여자에게 보인다
 * - 휴대폰·이메일은 요청을 수락한 두 사람에게만 보인다
 * 화면과 서버가 같이 쓴다 (서명 링크는 pmf-access.ts)
 */
export type PmfKind = "mentor" | "mentee";
export type PmfFormat = "remote" | "phone" | "in_person";

export type PmfMember = {
  id: string;
  /** 로그인 링크를 받는 주소 (소문자) */
  email: string;
  kind: PmfKind;
  name: string;
  company: string;
  /** 직함 (예: 대표, CTO) */
  title: string;
  /** 아이템·사업 한 줄 */
  item: string;
  /** 타깃 고객 */
  target: string;
  /** 상세 경력: 다른 참여자가 보고 인터뷰를 요청할지 정한다 */
  career: string;
  /** 인터뷰에서 확인하고 싶은 것 */
  ask: string;
  /** 내가 인터뷰 상대로 도울 수 있는 분야·고객 경험 */
  offer: string;
  formats: PmfFormat[];
  /** 수락한 상대에게만 보인다 */
  phone: string;
  /** 연결 기록(참여 프로그램 · 만난 멘토 · 소개)을 같이 공개한 회원끼리 보여 준다. 처음에는 꺼져 있다 */
  share_history?: boolean;
  /** paused면 목록에서 숨고 새 요청을 받지 않는다 */
  status: "active" | "paused";
  created_at: string;
  updated_at: string;
};

export type PmfRequestStatus = "requested" | "accepted" | "declined" | "cancelled";
export type PmfRequest = {
  id: string;
  from_email: string;
  to_email: string;
  message: string;
  status: PmfRequestStatus;
  /** 거절할 때 남기는 한마디 (선택) */
  reply: string;
  created_at: string;
  decided_at: string | null;
};

export const PMF_KIND_LABEL: Record<PmfKind, string> = { mentor: "멘토", mentee: "멘티" };
export const PMF_FORMAT_LABEL: Record<PmfFormat, string> = { remote: "화상", phone: "전화", in_person: "대면" };
export const PMF_FORMATS: PmfFormat[] = ["remote", "phone", "in_person"];
export const PMF_STATUS_LABEL: Record<PmfRequestStatus, string> = { requested: "답변 기다리는 중", accepted: "수락됨", declined: "이번엔 어려움", cancelled: "요청 취소" };

/** 하루에 보낼 수 있는 요청 수 */
export const PMF_DAILY_REQUESTS = 10;
export const PMF_LIMITS = { name: 40, company: 80, title: 30, item: 120, target: 200, career: 3000, ask: 600, offer: 600, phone: 30, message: 1000, reply: 300 } as const;
/** 경력은 이만큼은 적어야 참여할 수 있다 (경력을 보고 요청하므로) */
export const PMF_CAREER_MIN = 30;

/** 화면에 보내는 다른 참여자 정보: 연락처는 수락한 사이일 때만 채운다 */
export type PmfPublicMember = Omit<PmfMember, "email" | "phone" | "status" | "updated_at" | "share_history"> & {
  contact: { email: string; phone: string } | null;
  /** 두 사람 모두 연결 기록 공개를 켰을 때만 */
  history?: History | null;
};
