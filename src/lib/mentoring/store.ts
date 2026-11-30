import { randomBytes, randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { SEED_DATES, SLOT_HOURS, todayKST, type Booking, type BookingStatus, type Slot } from "./config";

/**
 * 예약 저장소. 멘토마다(slug) 가능 시간과 신청을 따로 둔다.
 * - SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY가 있으면 Supabase(PostgREST)를 쓴다
 * - 없으면 개발 중에만 .data/mentoring.json 임시 저장소를 쓴다 (운영에서는 '준비 중')
 */

export class SlotTakenError extends Error {}

export type Avail = { mentor: string; date: string; hour: number };

type Store = {
  listAvailability(mentor?: string): Promise<Avail[]>;
  setAvailability(mentor: string, date: string, hour: number, open: boolean): Promise<void>;
  listBookings(mentor?: string): Promise<Booking[]>;
  getBookingByToken(token: string): Promise<Booking | null>;
  createBooking(input: Omit<Booking, "id" | "token" | "status" | "mentor_note" | "created_at" | "decided_at">): Promise<Booking>;
  updateBooking(id: string, patch: Partial<Pick<Booking, "status" | "mentor_note" | "decided_at">>): Promise<Booking | null>;
};

const SEED_MENTOR = "park-yonggeun";
const newToken = () => randomBytes(18).toString("base64url");
const active = (s: BookingStatus) => s === "requested" || s === "confirmed";

/* ---------- Supabase ---------- */
function supabaseStore(url: string, key: string): Store {
  const base = `${url.replace(/\/$/, "")}/rest/v1`;
  const headers = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
  const req = async (pathAndQuery: string, init: RequestInit = {}) => {
    const res = await fetch(`${base}${pathAndQuery}`, { ...init, headers: { ...headers, ...(init.headers ?? {}) }, cache: "no-store" });
    if (res.status === 409) throw new SlotTakenError("slot taken");
    if (!res.ok) throw new Error(`Supabase ${res.status}: ${await res.text()}`);
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  };
  const m = (mentor?: string) => (mentor ? `&mentor=eq.${encodeURIComponent(mentor)}` : "");
  return {
    listAvailability: (mentor) => req(`/availability?select=mentor,date,hour${m(mentor)}&order=date.asc,hour.asc`),
    async setAvailability(mentor, date, hour, open) {
      if (open)
        await req(`/availability`, { method: "POST", headers: { Prefer: "resolution=ignore-duplicates" }, body: JSON.stringify({ mentor, date, hour }) });
      else await req(`/availability?mentor=eq.${encodeURIComponent(mentor)}&date=eq.${date}&hour=eq.${hour}`, { method: "DELETE" });
    },
    listBookings: (mentor) => req(`/bookings?select=*${m(mentor)}&order=date.asc,hour.asc,created_at.desc`),
    async getBookingByToken(token) {
      const rows = await req(`/bookings?select=*&token=eq.${encodeURIComponent(token)}&limit=1`);
      return rows?.[0] ?? null;
    },
    async createBooking(input) {
      const rows = await req(`/bookings`, { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ ...input, token: newToken() }) });
      return rows[0];
    },
    async updateBooking(id, patch) {
      const rows = await req(`/bookings?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify(patch) });
      return rows?.[0] ?? null;
    },
  };
}

/* ---------- 개발용 임시 저장소 ---------- */
type FileData = { availability: Avail[]; bookings: Booking[] };
const FILE = path.join(process.cwd(), ".data", "mentoring.json");
async function readFile(): Promise<FileData> {
  try {
    const d: FileData = JSON.parse(await fs.readFile(FILE, "utf8"));
    // 멘토 구분 이전에 만든 데이터는 기본 멘토로
    d.availability = d.availability.map((a) => ({ ...a, mentor: a.mentor ?? SEED_MENTOR }));
    d.bookings = d.bookings.map((b) => ({ ...b, mentor: b.mentor ?? SEED_MENTOR }));
    return d;
  } catch {
    const seed: FileData = {
      availability: SEED_DATES.flatMap((date) => SLOT_HOURS.map((hour) => ({ mentor: SEED_MENTOR, date, hour }))),
      bookings: [],
    };
    await writeFile(seed);
    return seed;
  }
}
async function writeFile(data: FileData) {
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  await fs.writeFile(FILE, JSON.stringify(data, null, 2), "utf8");
}
const byDate = (a: { date: string; hour: number }, b: { date: string; hour: number }) => a.date.localeCompare(b.date) || a.hour - b.hour;
function fileStore(): Store {
  return {
    async listAvailability(mentor) {
      return (await readFile()).availability.filter((a) => !mentor || a.mentor === mentor).sort(byDate);
    },
    async setAvailability(mentor, date, hour, open) {
      const d = await readFile();
      d.availability = d.availability.filter((a) => !(a.mentor === mentor && a.date === date && a.hour === hour));
      if (open) d.availability.push({ mentor, date, hour });
      await writeFile(d);
    },
    async listBookings(mentor) {
      return (await readFile()).bookings.filter((b) => !mentor || b.mentor === mentor).sort(byDate);
    },
    async getBookingByToken(token) {
      return (await readFile()).bookings.find((b) => b.token === token) ?? null;
    },
    async createBooking(input) {
      const d = await readFile();
      if (d.bookings.some((b) => b.mentor === input.mentor && b.date === input.date && b.hour === input.hour && active(b.status)))
        throw new SlotTakenError("slot taken");
      const b: Booking = { ...input, id: randomUUID(), token: newToken(), status: "requested", mentor_note: "", created_at: new Date().toISOString(), decided_at: null };
      d.bookings.push(b);
      await writeFile(d);
      return b;
    },
    async updateBooking(id, patch) {
      const d = await readFile();
      const b = d.bookings.find((x) => x.id === id);
      if (!b) return null;
      Object.assign(b, patch);
      await writeFile(d);
      return b;
    },
  };
}

/** 사용할 저장소. 운영에서 Supabase 설정이 없으면 null (페이지는 '준비 중'을 보여 준다) */
export function getStore(): Store | null {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && key) return supabaseStore(url, key);
  if (process.env.NODE_ENV !== "production") return fileStore();
  return null;
}

/** 공개 달력용: 한 멘토의 오늘 이후 열린 칸과 각 칸의 상태 (신청자 정보는 넣지 않는다) */
export async function publicSlots(store: Store, mentor: string): Promise<Slot[]> {
  const today = todayKST();
  const [avail, bookings] = await Promise.all([store.listAvailability(mentor), store.listBookings(mentor)]);
  const taken = new Map<string, BookingStatus>();
  for (const b of bookings) if (active(b.status)) taken.set(`${b.date}-${b.hour}`, b.status);
  return avail
    .filter((a) => a.date >= today)
    .map((a) => {
      const s = taken.get(`${a.date}-${a.hour}`);
      return { date: a.date, hour: a.hour, state: s === "confirmed" ? "booked" : s === "requested" ? "pending" : "open" } as Slot;
    });
}
