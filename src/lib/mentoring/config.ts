/** 멘토링 예약 설정 */

/** 하루 시간 칸 (시작 시각). 1시간 단위 */
export const SLOT_HOURS = [14, 15, 16, 17] as const;

export const slotLabel = (hour: number) => `${String(hour).padStart(2, "0")}:00 ~ ${String(hour + 1).padStart(2, "0")}:00`;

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
  name: string;
  org: string;
  email: string;
  phone: string;
  message: string;
  status: BookingStatus;
  mentor_note: string;
  created_at: string;
  decided_at: string | null;
};

export type SlotState = "open" | "pending" | "booked";
export type Slot = { date: string; hour: number; state: SlotState };
