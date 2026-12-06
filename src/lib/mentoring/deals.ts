/**
 * 기관 영업 관리: 기관(운영사)과 진행 중인 일감 하나하나를 '영업 카드'로 둔다.
 * 관심 → 제안 → 협의 → 계약 → 진행 → 완료 순서로 옮기고, 무산되면 무산으로 둔다.
 * 화면(고객 탭 · 영업 보드)과 서버가 같이 쓴다.
 */
export type DealStage = "lead" | "proposal" | "negotiation" | "won" | "running" | "done" | "lost";

/** 단계가 바뀐 기록 (고객 기록에 자동으로 보인다) */
export type DealMove = { stage: DealStage; at: string };

export type Deal = {
  id: string;
  mentor: string;
  /** 예: 2027 관악S밸리 IR 컨설팅 */
  title: string;
  /** 기관명 */
  org: string;
  /** 담당자 이메일 (고객 목록의 사람과 이어진다. 없으면 '') */
  contact: string;
  stage: DealStage;
  /** 예상·계약 금액 (원). 모르면 null */
  amount: number | null;
  /** 예상 시기 YYYY-MM (모르면 '') */
  expected: string;
  /** 보낸 제안서 id */
  offer: string | null;
  /** 계약 뒤 이어진 프로젝트 id */
  project: string | null;
  note: string;
  /** 무산 사유 */
  lost_reason: string;
  history: DealMove[];
  created_at: string;
  updated_at: string;
};

export const DEAL_STAGES: { stage: DealStage; label: string; hint: string; tone: string }[] = [
  { stage: "lead", label: "관심", hint: "이야기가 오간 단계", tone: "bg-sky-1 text-planet-ink" },
  { stage: "proposal", label: "제안", hint: "제안서·견적을 보냄", tone: "bg-[#f0e8ff] text-[#4f30b8]" },
  { stage: "negotiation", label: "협의", hint: "조건·일정 조율 중", tone: "bg-[#fff5e4] text-[#865510]" },
  { stage: "won", label: "계약", hint: "계약·확정됨", tone: "bg-[#e7f6ee] text-[#1d6a45]" },
  { stage: "running", label: "진행", hint: "프로그램 진행 중", tone: "bg-[#e3f1ff] text-[#1f5d99]" },
  { stage: "done", label: "완료", hint: "끝남 · 재계약 기회", tone: "bg-ink/10 text-ink" },
  { stage: "lost", label: "무산", hint: "보류·무산", tone: "bg-[#fdecec] text-[#9a3030]" },
];
export const DEAL_STAGE_LABEL = Object.fromEntries(DEAL_STAGES.map((s) => [s.stage, s.label])) as Record<DealStage, string>;
export const isDealStage = (v: string): v is DealStage => DEAL_STAGES.some((s) => s.stage === v);
/** 아직 계약 전인 영업 */
export const OPEN_STAGES: DealStage[] = ["lead", "proposal", "negotiation"];
/** 계약이 된 영업 (계약·진행·완료) */
export const WON_STAGES: DealStage[] = ["won", "running", "done"];

/** 보드에서 '다음 단계'로 옮길 곳 (완료·무산은 끝) */
export function nextStage(s: DealStage): DealStage | null {
  const order: DealStage[] = ["lead", "proposal", "negotiation", "won", "running", "done"];
  const i = order.indexOf(s);
  return i >= 0 && i < order.length - 1 ? order[i + 1] : null;
}

/** 12,000,000 → 1,200만원 · 150,000,000 → 1.5억원 */
export function won(amount: number | null | undefined): string {
  if (amount == null) return "";
  if (amount >= 100_000_000) return `${Math.round(amount / 10_000_000) / 10}억원`;
  if (amount >= 10_000) return `${Math.round(amount / 10_000).toLocaleString("ko-KR")}만원`;
  return `${amount.toLocaleString("ko-KR")}원`;
}

/** 2027-03 → 2027년 3월 */
export const monthLabel = (ym: string) => (/^\d{4}-\d{2}$/.test(ym) ? `${ym.slice(0, 4)}년 ${Number(ym.slice(5))}월` : "");

export const MAX_DEALS = 300;
