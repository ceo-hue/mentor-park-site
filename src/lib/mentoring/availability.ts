import { slotCapacity, slotSplit } from "./config";

/** capacity: 그룹(동시 진행) 인원 (2~10). split: 1:1 나누기 칸 수 (2~4). 둘 중 하나만 쓰고, 기본값이면 넣지 않는다 (저장소의 예전 비교 방식과 맞추기 위해) */
export type AvailabilitySettings = { project: string | null; in_person: boolean; remote: boolean; capacity?: number; split?: number; place?: string };
export const SLOT_PLACE_MAX = 120;

export type AvailabilityChange = {
  date: string;
  hour: number;
  before: AvailabilitySettings | null;
  after: AvailabilitySettings | null;
};

export const availabilityKey = (date: string, hour: number) => `${date}-${hour}`;

export function availabilitySettings(slot?: (Omit<Partial<AvailabilitySettings>, "capacity" | "split" | "place"> & { capacity?: number | null; split?: number | null; place?: string | null }) | null): AvailabilitySettings | null {
  if (!slot) return null;
  const split = slotSplit(slot.split ?? 1);
  const capacity = split > 1 ? 1 : slotCapacity(slot.capacity ?? 1);
  // 대면 장소는 대면이 열린 칸에만 둔다
  const place = slot.in_person ? (slot.place ?? "").trim().slice(0, SLOT_PLACE_MAX) : "";
  return { project: slot.project ?? null, in_person: Boolean(slot.in_person), remote: Boolean(slot.remote), ...(capacity > 1 ? { capacity } : {}), ...(split > 1 ? { split } : {}), ...(place ? { place } : {}) };
}

/** 칸이 받을 수 있는 사람 수: 그룹 인원 또는 나눈 칸 수 */
export const slotSeats = (slot?: { capacity?: number | null; split?: number | null } | null) => (slotSplit(slot?.split ?? 1) > 1 ? slotSplit(slot?.split ?? 1) : slotCapacity(slot?.capacity ?? 1));

export function sameAvailability(a: AvailabilitySettings | null, b: AvailabilitySettings | null) {
  return a === b || (a !== null && b !== null && a.project === b.project && a.in_person === b.in_person && a.remote === b.remote && (a.capacity ?? 1) === (b.capacity ?? 1) && (a.split ?? 1) === (b.split ?? 1) && (a.place ?? "") === (b.place ?? ""));
}
