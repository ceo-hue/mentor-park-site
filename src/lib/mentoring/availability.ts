export type AvailabilitySettings = { project: string | null; in_person: boolean; remote: boolean };

export type AvailabilityChange = {
  date: string;
  hour: number;
  before: AvailabilitySettings | null;
  after: AvailabilitySettings | null;
};

export const availabilityKey = (date: string, hour: number) => `${date}-${hour}`;

export function availabilitySettings(slot?: Partial<AvailabilitySettings>): AvailabilitySettings | null {
  return slot ? { project: slot.project ?? null, in_person: Boolean(slot.in_person), remote: Boolean(slot.remote) } : null;
}

export function sameAvailability(a: AvailabilitySettings | null, b: AvailabilitySettings | null) {
  return a === b || (a !== null && b !== null && a.project === b.project && a.in_person === b.in_person && a.remote === b.remote);
}
