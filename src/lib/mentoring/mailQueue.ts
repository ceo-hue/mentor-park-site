import type { MailLogKind } from "./config";
import type { ContactKind } from "./contacts";

/**
 * 예약 메일: 정한 시각에 나갈 메일 한 통.
 * - 예약할 때 본문을 만들어 두는 메일 (참가 안내, 추가 안내, 참가자 안내, 고객 메일)
 * - 보낼 때 최신 정보로 만드는 메일 (멘토링 전날 알림, 진행 현황 보고) → job
 */
export type QueueStatus = "scheduled" | "sending" | "sent" | "failed" | "cancelled";
export type QueueSource = "invite" | "extra" | "report" | "notice" | "campaign" | "reminder";
export type QueueAttachment = { filename: string; content: string; cid?: string };

/** 보낸 뒤 남길 기록 */
export type QueueEffect =
  /** 예약(1:1)의 메일 기록. confirmed면 보내기 직전에 예약이 아직 확정인지 본다 */
  | { t: "booking-log"; id: string; kind: MailLogKind; note?: string; confirmed?: boolean }
  /** 고객 기록 (처음이면 자동으로 모인 이름·연락처와 함께 저장) */
  | { t: "contact-log"; /** 처음 저장하는 고객이면 이 id로 (서류 다운로드 링크에 담긴 id) */ id?: string; kind: ContactKind; email: string; org: string; person: string; title: string; phone: string; item: string; text: string; /** 자료 요청: 회신 기한을 다음 연락으로 잡는다 */ next?: { at: string; text: string } };

/** 보낼 때 만드는 메일 */
export type ProjectMailJob = { t:"project-notice"; id:string; /** 배정 버전. quote가 있으면 견적 차수 */ version:number; member?:string;
  /** sent: 의뢰인에게 견적 도착, decided: 운영 담당자에게 승인·수정 요청 */ quote?:"sent"|"decided" };
export type QueueJob =
  | ProjectMailJob
  | { t: "reminder-booking"; id: string; date: string; hour: number }
  | { t: "reminder-group"; signup: string; project: string; group: string; date: string; start: string }
  | { t: "report"; project: string; email: string; note: string; files?: string[] };

export type QueuedMail = {
  id: string;
  mentor: string;
  source: QueueSource;
  label: string;
  to_email: string;
  subject: string;
  html: string;
  attachments: QueueAttachment[];
  reply_to: string;
  send_at: string;
  status: QueueStatus;
  error: string;
  tries: number;
  effects: QueueEffect[];
  job: QueueJob | null;
  dedupe: string | null;
  batch: string | null;
  created_at: string;
  sent_at: string | null;
};
/** 목록용 (본문·첨부 없이) */
export type QueuedMailRow = Omit<QueuedMail, "html" | "attachments">;
export const QUEUE_ROW_COLUMNS = "id,mentor,source,label,to_email,subject,reply_to,send_at,status,error,tries,effects,job,dedupe,batch,created_at,sent_at";

/** reminder 전날 알림, reminder_hour 보낼 시각, sms 예약 안내·전날 알림을 문자로도 보낼지 */
export type MailSettings = { reminder: boolean; reminder_hour: number; sms: boolean };
export const DEFAULT_MAIL_SETTINGS: MailSettings = { reminder: true, reminder_hour: 9, sms: true };

export const QUEUE_SOURCE_LABEL: Record<QueueSource, string> = {
  invite: "참가 안내",
  extra: "추가 안내",
  report: "진행 현황 보고",
  notice: "참가자 안내",
  campaign: "고객 메일",
  reminder: "전날 알림",
};
export const QUEUE_STATUS_LABEL: Record<QueueStatus, string> = {
  scheduled: "예약됨",
  sending: "보내는 중",
  sent: "보냄",
  failed: "못 보냄",
  cancelled: "취소",
};

/** 예약은 이만큼 뒤까지 */
export const MAX_SCHEDULE_DAYS = 180;
/** 보내기에 실패하면 이 횟수까지 다시 해 본다 (10분 간격) */
export const MAX_TRIES = 3;

/**
 * 화면의 "YYYY-MM-DDTHH:MM"(한국 시간)을 ISO 시각으로. 빈 값이면 null(지금 보내기).
 * 너무 이르거나(1분 안) 너무 먼 시각이면 error.
 */
export function parseSendAt(value: unknown): { at: string | null; error?: string } {
  const v = typeof value === "string" ? value.trim() : "";
  if (!v) return { at: null };
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) return { at: null, error: "보낼 날짜와 시각을 다시 골라 주세요." };
  const t = Date.parse(`${v}:00+09:00`);
  if (!Number.isFinite(t)) return { at: null, error: "보낼 날짜와 시각을 다시 골라 주세요." };
  if (t < Date.now() + 60_000) return { at: null, error: "보낼 시각이 이미 지났습니다. 지금 이후로 골라 주세요." };
  if (t > Date.now() + MAX_SCHEDULE_DAYS * 86_400_000) return { at: null, error: `예약은 ${MAX_SCHEDULE_DAYS}일 안으로만 할 수 있습니다.` };
  return { at: new Date(t).toISOString() };
}

/** 광고성 메일은 밤 9시~아침 8시(한국 시간)에 보내면 안 된다 (정보통신망법: 야간 전송은 별도 동의 필요) */
export function nightKST(iso: string) {
  const h = new Date(Date.parse(iso) + 9 * 3_600_000).getUTCHours();
  return h >= 21 || h < 8;
}
export const NIGHT_PROMO_ERROR = "광고성 메일은 밤 9시~아침 8시에 보낼 수 없습니다. 아침 8시~밤 9시 사이로 골라 주세요.";
/** 고객 메일 중 광고성 메일인지 (제목이 (광고)로 시작) */
export const isPromo = (q: { source: QueueSource; subject: string }) => q.source === "campaign" && q.subject.startsWith("(광고)");

const DOW = ["일", "월", "화", "수", "목", "금", "토"];
/** 한국 시간으로 "12. 10.(수) 09:00" */
export function whenLabel(iso: string) {
  const d = new Date(Date.parse(iso) + 9 * 3_600_000);
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${d.getUTCMonth() + 1}. ${d.getUTCDate()}.(${DOW[d.getUTCDay()]}) ${hh}:${mm}`;
}

/** 한국 시간 날짜 date(YYYY-MM-DD)의 hour시 → ISO */
export const kstAt = (date: string, hour: number, minute = 0) => new Date(Date.parse(`${date}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00+09:00`)).toISOString();
/** YYYY-MM-DD에 days를 더한다 */
export function addDate(date: string, days: number) {
  const d = new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000);
  return d.toISOString().slice(0, 10);
}
