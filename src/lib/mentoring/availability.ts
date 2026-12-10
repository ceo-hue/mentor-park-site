import { slotCapacity } from "./config";

/** capacity: 동시 신청 인원 (2~10). 1:1 칸은 이 값을 넣지 않는다 (저장소의 예전 비교 방식과 맞추기 위해) */
export type AvailabilitySettings = { project: string | null; in_person: boolean; remote: boolean; capacity?: number };

export type AvailabilityChange = {
  date: string;
  hour: number;
  before: AvailabilitySettings | null;
  after: AvailabilitySettings | null;
};

export const availabilityKey = (date: string, hour: number) => `${date}-${hour}`;

export function availabilitySettings(slot?: (Omit<Partial<AvailabilitySettings>, "capacity"> & { capacity?: number | null }) | null): AvailabilitySettings | null {
  if (!slot) return null;
  const capacity = slotCapacity(slot.capacity ?? 1);
  return { project: slot.project ?? null, in_person: Boolean(slot.in_person), remote: Boolean(slot.remote), ...(capacity > 1 ? { capacity } : {}) };
}

export function sameAvailability(a: AvailabilitySettings | null, b: AvailabilitySettings | null) {
  return a === b || (a !== null && b !== null && a.project === b.project && a.in_person === b.in_person && a.remote === b.remote && (a.capacity ?? 1) === (b.capacity ?? 1));
}
