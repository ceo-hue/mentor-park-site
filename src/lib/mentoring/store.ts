import { meetingModesFor, SLOT_HOURS, todayKST, type BookingStatus, type Slot } from "./config";
import { type Store, active } from "./stores/shared";
import { supabaseStore } from "./stores/supabase";
import { fileStore } from "./stores/file";
import { FRESH, syncMentorProfiles } from "./profiles";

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
  const store = pickStore();
  // 관리 화면에서 고친 멘토 프로필을 미리 읽어 둔다 (30초에 한 번). 메일·화면이 findMentor()로 새 값을 본다
  if (store) void syncMentorProfiles(store);
  return store;
}

function pickStore(): Store | null {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && key) return supabaseStore(url, key);
  if (process.env.NODE_ENV !== "production") return fileStore();
  return null;
}

/** 멘토 프로필(이름·사진·경력 등)을 다 읽을 때까지 기다린다. 화면을 그리거나 메일을 만들기 전에 부른다 */
export async function mentorsReady(force = false) {
  const store = pickStore();
  if (store) await syncMentorProfiles(store, force ? 0 : FRESH);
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
