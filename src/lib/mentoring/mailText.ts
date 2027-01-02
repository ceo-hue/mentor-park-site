/**
 * 메일 문구 (디자인은 고정, 글만 바꾼다). 서버의 메일 발송과 멘토 관리의 문구 편집기가 함께 쓴다.
 * {이름} 같은 자리표시는 보낼 때 실제 값으로 바뀐다.
 */

export type MailKind = "invite" | "received" | "confirmed" | "updated" | "declined" | "cancelled" | "proposal_received" | "proposal_declined";

/** 편집할 수 있는 칸: 제목(메일 제목줄), 큰 제목, 부제, 인사, 본문 */
export type MailText = { subject: string; title: string; sub: string; greeting: string; body: string };
export type MailTexts = Partial<Record<MailKind, Partial<MailText>>>;

export const MAIL_KINDS: { kind: MailKind; label: string; when: string; fixed: string }[] = [
  { kind: "invite", label: "참가 안내", when: "멘토 관리에서 '참가자에게 안내 메일'을 보낼 때", fixed: "회차 카드 · 신청 버튼과 비밀번호 · QR · 신청 방법" },
  { kind: "received", label: "신청 접수", when: "멘토 확인이 필요한 신청이 들어왔을 때 (멘티에게)", fixed: "신청 일정 카드 · 신청 상태 버튼" },
  { kind: "confirmed", label: "예약 확정", when: "멘토가 확정했거나 즉시 확정 신청을 했을 때", fixed: "일정 카드(일시·회차·방식·장소·접속 링크) · 멘토 안내 · 상태 버튼 · 내 멘토링 버튼" },
  { kind: "updated", label: "일정 최종 확인", when: "확정된 예약에서 멘토가 '일정 최종 확인 · 멘티에게 안내'를 눌렀을 때", fixed: "일정 카드(일시·회차·방식·장소·접속 링크) · 멘토 안내 · 상태 버튼 · 내 멘토링 버튼" },
  { kind: "declined", label: "일정 조정", when: "멘토가 신청을 거절했을 때", fixed: "신청했던 일정 · 멘토 안내 · 다른 시간 고르기 버튼" },
  { kind: "cancelled", label: "일정 취소", when: "멘토가 확정된 예약을 '예약 취소'로 취소했을 때", fixed: "취소된 일정 · 멘토 안내 · 다른 시간 고르기 버튼" },
  { kind: "proposal_received", label: "역제안 접수", when: "멘티가 다른 시간을 제안했을 때 (멘티에게)", fixed: "제안한 시간 목록 · 상태 버튼" },
  { kind: "proposal_declined", label: "역제안 조정", when: "멘토가 역제안을 거절했을 때", fixed: "제안했던 시간 목록 · 멘토 안내 · 상태 버튼" },
];

/** 자리표시: 보낼 때 실제 값으로 바뀐다 */
export const MAIL_VARS: { key: string; desc: string }[] = [
  { key: "이름", desc: "받는 사람 이름" },
  { key: "소속", desc: "받는 사람 소속·아이템" },
  { key: "멘토", desc: "멘토 이름" },
  { key: "멘토링", desc: "멘토링 이름 (없으면 '멘토링')" },
  { key: "소개", desc: "멘토링 소개 문구" },
  { key: "일시", desc: "예: 12월 8일 (화) 14:00 ~ 15:00" },
  { key: "회차", desc: "예: 2회차" },
  { key: "방식", desc: "대면 / 비대면" },
  { key: "장소", desc: "대면 장소" },
  { key: "접속링크", desc: "비대면 접속 링크" },
];

export const DEFAULT_MAIL: Record<MailKind, MailText> = {
  invite: {
    subject: "[온에어플래닛] {멘토링} 멘토링 일정 신청 안내",
    title: "{멘토링}",
    sub: "1:1 맞춤 멘토링 일정 신청 안내",
    greeting: "{이름} 대표님, 안녕하세요.",
    body: "{소개}",
  },
  received: {
    subject: "[온에어플래닛] {멘토} 멘토 멘토링 신청이 접수되었습니다 · {일시}",
    title: "신청이 접수되었습니다",
    sub: "{멘토링} · {멘토} 멘토",
    greeting: "{이름} 대표님, 안녕하세요.",
    body: "멘토가 일정을 확인한 뒤 확정되면 메일로 알려 드립니다.\n진행 상태는 아래 버튼에서도 확인할 수 있습니다.",
  },
  confirmed: {
    subject: "[온에어플래닛] {멘토링} {회차} 예약이 확정되었습니다 · {일시}",
    title: "예약이 확정되었습니다",
    sub: "{멘토링} · {멘토} 멘토",
    greeting: "{이름} 대표님, 안녕하세요.",
    body: "신청하신 멘토링 일정이 확정되었습니다. 아래 일정을 확인해 주세요.\n일정 변경이 필요하면 이 메일에 회신해 주세요.",
  },
  updated: {
    subject: "[온에어플래닛] {멘토} 멘토가 멘토링 일정을 최종 확인했습니다 · {일시}",
    title: "멘토가 일정을 최종 확인했습니다",
    sub: "{멘토링} · {멘토} 멘토",
    greeting: "{이름} 대표님, 안녕하세요.",
    body: "{멘토} 멘토가 아래 멘토링 일정을 최종 확인했습니다.\n일시와 진행 방법(장소 또는 접속 링크)을 확인해 주세요. 멘토링 때 뵙겠습니다.\n일정 변경이 필요하면 이 메일에 회신해 주세요.",
  },
  declined: {
    subject: "[온에어플래닛] 멘토링 일정 조정이 필요합니다",
    title: "일정 조정이 필요합니다",
    sub: "{멘토링} · {멘토} 멘토",
    greeting: "{이름} 대표님, 안녕하세요.",
    body: "신청하신 시간에는 진행이 어렵습니다.\n신청 페이지에서 다른 가능한 시간을 골라 다시 신청해 주세요.",
  },
  cancelled: {
    subject: "[온에어플래닛] 멘토링 일정이 취소되었습니다 · {일시}",
    title: "멘토링 일정이 취소되었습니다",
    sub: "{멘토링} · {멘토} 멘토",
    greeting: "{이름} 대표님, 안녕하세요.",
    body: "확정되었던 아래 멘토링 일정이 취소되었습니다. 불편을 드려 죄송합니다.\n신청 페이지에서 다른 가능한 시간을 골라 다시 신청해 주세요.\n궁금한 점은 이 메일에 회신해 주세요.",
  },
  proposal_received: {
    subject: "[온에어플래닛] {멘토} 멘토에게 시간 제안이 전달되었습니다",
    title: "시간 제안이 전달되었습니다",
    sub: "{멘토링} · {멘토} 멘토",
    greeting: "{이름} 대표님, 안녕하세요.",
    body: "멘토가 아래 시간 중 하나를 고르면 예약이 확정되고 메일로 알려 드립니다.",
  },
  proposal_declined: {
    subject: "[온에어플래닛] {멘토} 멘토 일정 조정이 필요합니다",
    title: "제안하신 시간에는 진행이 어렵습니다",
    sub: "{멘토링} · {멘토} 멘토",
    greeting: "{이름} 대표님, 안녕하세요.",
    body: "신청 페이지에서 열린 시간을 고르거나 다른 시간을 다시 제안해 주세요.",
  },
};

/** 멘토링에 저장된 문구와 기본 문구를 합친다 */
export const mailTextFor = (kind: MailKind, saved?: MailTexts | null): MailText => ({ ...DEFAULT_MAIL[kind], ...(saved?.[kind] ?? {}) });

/** 예전 이름의 자리표시: 멘토가 저장해 둔 문구에 남아 있어도 그대로 채운다 */
const VAR_ALIAS: Record<string, string> = { 프로젝트: "멘토링" };

/** {이름} 같은 자리표시를 값으로 바꾼다. 값이 없으면 빈칸 */
export const fillVars = (text: string, vars: Record<string, string>) =>
  text.replace(/\{([^{}\s]{1,10})\}/g, (all, key: string) => {
    const k = key in vars ? key : VAR_ALIAS[key];
    return k && k in vars ? vars[k] : all;
  });
