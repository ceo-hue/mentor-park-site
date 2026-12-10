import { meetingModesFor, slotCapacity, slotPlace, slotSplit, SLOT_HOURS, todayKST, type Slot, type SlotState } from "./config";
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
  // 칸마다 진행 중인 신청 수와, 하나라도 확인 대기인지
  const taken = new Map<string, { count: number; waiting: boolean; parts: number[] }>();
  for (const b of bookings) {
    if (!active(b.status)) continue;
    const key = `${b.date}-${b.hour}`;
    const t = taken.get(key) ?? { count: 0, waiting: false, parts: [] };
    taken.set(key, { count: t.count + 1, waiting: t.waiting || b.status === "requested", parts: [...t.parts, b.minute ?? 0] });
  }
  return avail
    .filter((a) => a.date >= today && SLOT_HOURS.some((hour) => hour === a.hour) && (a.project ?? null) === project)
    .map((a): Slot => {
      // 1:1 나누기 칸은 나눈 칸 수만큼, 그룹 칸은 인원만큼 받는다
      const split = slotSplit(a.split ?? 1);
      const capacity = split > 1 ? split : slotCapacity(a.capacity ?? 1);
      const t = taken.get(`${a.date}-${a.hour}`);
      const count = t?.count ?? 0;
      // 자리가 남아 있으면 계속 신청 가능
      const state: SlotState = count < capacity ? "open" : t?.waiting && capacity === 1 ? "pending" : "booked";
      return { date: a.date, hour: a.hour, state, modes: state === "open" ? meetingModesFor(a) : [], capacity, taken: count, split, parts: split > 1 ? (t?.parts ?? []) : [], place: slotPlace(a) || null };
    });
}
