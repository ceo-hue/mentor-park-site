import { meetingModesFor, SLOT_HOURS, todayKST, type BookingStatus, type Slot } from "./config";
import { type Store, active } from "./stores/shared";
import { supabaseStore } from "./stores/supabase";
import { fileStore } from "./stores/file";

/**
 * 예약 저장소. 멘토마다(slug) 가능 시간과 신청을 따로 둔다.
 * - SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY가 있으면 Supabase(PostgREST)를 쓴다
 * - 없으면 개발 중에만 .data/mentoring.json 임시 저장소를 쓴다 (운영에서는 '준비 중')
 * 두 저장소는 stores/ 아래에 있고, 화면과 액션은 여기서 getStore()로 하나를 받는다.
 */

export { SlotTakenError, SlotChangedError, missingTable, ifMissing, GroupSignupError } from "./stores/shared";
export type { GroupSignupProblem, Avail } from "./stores/shared";
export { writePrivateFile } from "./stores/file";

export type AnyStore = Store;

/** 사용할 저장소. 운영에서 Supabase 설정이 없으면 null (페이지는 '준비 중'을 보여 준다) */
export function getStore(): Store | null {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && key) return supabaseStore(url, key);
  if (process.env.NODE_ENV !== "production") return fileStore();
  return null;
}

/** 공개 달력용: 한 멘토의 오늘 이후 열린 칸과 각 칸의 상태 (신청자 정보는 넣지 않는다) */
export async function publicSlots(store: Store, mentor: string, project: string | null = null): Promise<Slot[]> {
  const today = todayKST();
  const [avail, bookings] = await Promise.all([store.listAvailability(mentor), store.listBookings(mentor)]);
  const taken = new Map<string, BookingStatus>();
  for (const b of bookings) if (active(b.status)) taken.set(`${b.date}-${b.hour}`, b.status);
  return avail
    .filter((a) => a.date >= today && SLOT_HOURS.some((hour) => hour === a.hour) && (a.project ?? null) === project)
    .map((a) => {
      const s = taken.get(`${a.date}-${a.hour}`);
      return { date: a.date, hour: a.hour, state: s === "confirmed" ? "booked" : s === "requested" ? "pending" : "open", modes: s ? [] : meetingModesFor(a) };
    });
}
