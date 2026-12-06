import { randomBytes, randomUUID } from "node:crypto";
import { mkdirSync, promises as fs, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { allowsMeetingMode, meetingModesFor, SEED_DATES, SEED_HOURS, SLOT_HOURS, todayKST, type Booking, type BookingStatus, type GroupSignup, type MeetingDefaults, type MeetingMode, type Project, type Proposal, type Slot } from "./config";
import { availabilityKey, availabilitySettings, sameAvailability, type AvailabilityChange } from "./availability";
import type { MentoringInquiry } from "./inquiries";
import type { StoredContact } from "./contacts";
import type { Offer } from "./offer";
import type { Deal } from "./deals";
import type { PmfMember, PmfRequest } from "./pmf";
import { DEFAULT_MAIL_SETTINGS, QUEUE_ROW_COLUMNS, type MailSettings, type QueuedMail, type QueuedMailRow, type QueueStatus } from "./mailQueue";

/**
 * 예약 저장소. 멘토마다(slug) 가능 시간과 신청을 따로 둔다.
 * - SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY가 있으면 Supabase(PostgREST)를 쓴다
 * - 없으면 개발 중에만 .data/mentoring.json 임시 저장소를 쓴다 (운영에서는 '준비 중')
 */

export class SlotTakenError extends Error {}
export class SlotChangedError extends Error {}

/** 표를 아직 만들지 않았을 때(그 기능의 SQL을 실행하기 전)의 오류인지 */
export function missingTable(e: unknown) {
  return e instanceof Error && /PGRST205|42P01|Could not find the table|does not exist/.test(e.message);
}
/**
 * `.catch(ifMissing([]))`: 표가 아직 없을 때만 fallback으로 넘어간다.
 * 연결 끊김 같은 다른 오류는 그대로 던진다. 빈 목록으로 숨기면 "고객 0명"처럼 보이고,
 * 그 빈 목록을 바탕으로 저장하면 기존 기록을 덮어쓸 수 있다.
 */
export function ifMissing<T>(fallback: T) {
  return (e: unknown): T => {
    if (missingTable(e)) return fallback;
    throw e;
  };
}
/** 그룹 신청을 받을 수 없을 때: full 정원 마감, dup 이미 그 그룹에 있음, limit 1인당 그룹 수 초과, missing 그룹 없음 */
export type GroupSignupProblem = "full" | "dup" | "limit" | "missing";
export class GroupSignupError extends Error {
  constructor(public problem: GroupSignupProblem) {
    super(`group signup ${problem}`);
  }
}
const groupProblem = (text: string): GroupSignupProblem | null => {
  const m = text.match(/mentoring_group_(full|dup|limit|missing)/);
  return m ? (m[1] as GroupSignupProblem) : text.includes("mentor_group_signups_once") ? "dup" : null;
};

export type Avail = { mentor: string; date: string; hour: number; project?: string | null } & Partial<Record<MeetingMode, boolean>>;

type Store = {
  allowMentorLoginAttempt(mentor: string, valid: boolean): Promise<boolean>;
  getSchedulePasswordHash(mentor: string): Promise<string | null>;
  getMeetingDefaults(mentor: string): Promise<MeetingDefaults>;
  setMeetingDefaults(mentor: string, defaults: MeetingDefaults): Promise<void>;
  setSchedulePasswordHash(mentor: string, passwordHash: string): Promise<void>;
  listAvailability(mentor?: string): Promise<Avail[]>;
  saveAvailability(mentor: string, changes: readonly AvailabilityChange[]): Promise<void>;
  /** open일 때 project로 연다 (null이면 기본 멘토링 일정) */
  setAvailability(mentor: string, date: string, hours: readonly number[], open: boolean, project?: string | null, modes?: Partial<Record<MeetingMode, boolean>>): Promise<void>;
  listProjects(mentor?: string): Promise<Project[]>;
  getProject(id: string): Promise<Project | null>;
  createProject(input: Omit<Project, "id" | "status" | "created_at" | "completed_at">): Promise<Project>;
  updateProject(
    id: string,
    patch: Partial<Pick<Project, "name" | "sessions" | "status" | "password_hash" | "completed_at" | "roster" | "plan" | "instant" | "intro" | "mail" | "managers" | "mail_password" | "one_on_one" | "group_mode" | "groups" | "group_pick" | "crew">>,
    mentor?: string
  ): Promise<Project | null>;
  setAvailabilityMode(mentor: string, date: string, hour: number, mode: MeetingMode, enabled: boolean): Promise<boolean>;
  listBookings(mentor?: string): Promise<Booking[]>;
  getBookingByToken(token: string): Promise<Booking | null>;
  listProposals(mentor?: string): Promise<Proposal[]>;
  listMentoringInquiries(mentor: string): Promise<MentoringInquiry[]>;
  createMentoringInquiry(input: Omit<MentoringInquiry, "status" | "created_at" | "note">): Promise<boolean>;
  updateMentoringInquiry(mentor: string, id: string, patch: Partial<Pick<MentoringInquiry, "status" | "note">>): Promise<void>;
  listContacts(mentor: string): Promise<StoredContact[]>;
  /** 같은 멘토·이메일이면 준 값만 고친다 (logs를 빼면 기록은 그대로) */
  saveContact(input: Pick<StoredContact, "id" | "mentor" | "kind" | "email"> & Partial<Omit<StoredContact, "id" | "mentor" | "kind" | "email" | "created_at" | "updated_at">>): Promise<void>;
  deleteContact(mentor: string, id: string): Promise<void>;
  listOffers(mentor: string): Promise<Offer[]>;
  getOfferByToken(token: string): Promise<Offer | null>;
  /** id가 같으면 고친다. 새로 만들 때만 token을 붙인다 */
  saveOffer(input: Pick<Offer, "id" | "mentor" | "title" | "data" | "profiles">): Promise<Offer>;
  deleteOffer(mentor: string, id: string): Promise<void>;
  /** 기관 영업 카드 (표가 아직 없으면 빈 목록) */
  listDeals(mentor: string): Promise<Deal[]>;
  /** id가 같으면 준 값만 고친다 */
  saveDeal(input: Pick<Deal, "id" | "mentor"> & Partial<Omit<Deal, "id" | "mentor" | "created_at" | "updated_at">>): Promise<void>;
  deleteDeal(mentor: string, id: string): Promise<void>;
  /** PMF 네트워크 참여자 (멘토와 상관없이 하나의 목록) */
  listPmfMembers(): Promise<PmfMember[]>;
  /** 같은 이메일이면 준 값만 고친다 */
  savePmfMember(input: Pick<PmfMember, "id" | "email" | "kind" | "name"> & Partial<Omit<PmfMember, "id" | "email" | "created_at" | "updated_at">>): Promise<void>;
  deletePmfMember(email: string): Promise<void>;
  /** 이 사람이 보내거나 받은 요청 */
  listPmfRequests(email: string): Promise<PmfRequest[]>;
  createPmfRequest(input: Pick<PmfRequest, "id" | "from_email" | "to_email" | "message">): Promise<void>;
  updatePmfRequest(id: string, patch: Partial<Pick<PmfRequest, "status" | "reply" | "decided_at">>): Promise<void>;
  /** 로그인 링크를 보내도 되는지 (gap초 안에 보낸 적이 있으면 false). true면 지금 보낸 것으로 적는다 */
  allowPmfLink(email: string, gapSeconds: number): Promise<boolean>;
  /** 예약 메일: 이 멘토의 최근 30일과 앞으로 보낼 메일 (본문 없이) */
  listMailQueue(mentor: string): Promise<QueuedMailRow[]>;
  getQueuedMail(id: string, mentor?: string): Promise<QueuedMail | null>;
  /** 넣었으면 true. dedupe가 같은 메일이 이미 있으면 false */
  enqueueMail(input: Omit<QueuedMail, "status" | "error" | "tries" | "created_at" | "sent_at">): Promise<boolean>;
  /** 모든 멘토의 때가 된 메일 */
  dueMail(now: string, limit: number): Promise<QueuedMail[]>;
  /** from을 주면 그 상태일 때만 바꾼다. 바뀐 행 (없으면 null) */
  updateQueuedMail(id: string, patch: Partial<Pick<QueuedMail, "status" | "error" | "tries" | "send_at" | "sent_at" | "subject">>, opts?: { mentor?: string; from?: QueueStatus }): Promise<QueuedMail | null>;
  getMailSettings(mentor: string): Promise<MailSettings>;
  saveMailSettings(mentor: string, settings: MailSettings): Promise<void>;
  getProposalByToken(token: string): Promise<Proposal | null>;
  createProposal(input: Omit<Proposal, "id" | "token" | "status" | "mentor_note" | "booking_token" | "created_at" | "decided_at">): Promise<Proposal>;
  updateProposal(id: string, patch: Partial<Pick<Proposal, "status" | "mentor_note" | "booking_token" | "decided_at">>, mentor?: string): Promise<Proposal | null>;
  createBooking(
    input: Omit<Booking, "id" | "token" | "status" | "mentor_note" | "meeting_place" | "meeting_link" | "project" | "session_no" | "session_done" | "created_at" | "decided_at"> &
      Partial<Pick<Booking, "meeting_place" | "meeting_link" | "project" | "session_no">>
  ): Promise<Booking>;
  updateBooking(id: string, patch: Partial<Pick<Booking, "status" | "mentor_note" | "meeting_place" | "meeting_link" | "session_done" | "decided_at" | "final_notified_at" | "mail_log">>, mentor?: string): Promise<Booking | null>;
  /** 멘토의 그룹 신청 (취소 포함) */
  listGroupSignups(mentor: string): Promise<GroupSignup[]>;
  /** 정원·중복·1인당 그룹 수를 확인하고 바로 확정. 안 되면 GroupSignupError */
  createGroupSignup(input: Pick<GroupSignup, "mentor" | "project" | "group_id" | "name" | "email" | "phone" | "company" | "item">): Promise<GroupSignup>;
  /** 그룹 옮기기·취소·메일 기록. 옮기거나 되살릴 때도 정원을 확인한다 */
  updateGroupSignup(id: string, patch: Partial<Pick<GroupSignup, "status" | "group_id" | "mail_log" | "cancelled_at">>, mentor: string): Promise<GroupSignup | null>;
};

const SEED_MENTOR = "park-yonggeun";
const newToken = () => randomBytes(18).toString("base64url");
const active = (s: BookingStatus) => s === "requested" || s === "confirmed";
// 장소·링크 열을 추가하기 전의 행도 같은 모양으로
const withDetails = (b: Booking): Booking => ({
  ...b,
  meeting_place: b.meeting_place ?? "",
  meeting_link: b.meeting_link ?? "",
  project: b.project ?? null,
  session_no: b.session_no ?? null,
  session_done: b.session_done ?? false,
  final_notified_at: b.final_notified_at ?? null,
});
const newProjectId = () => `p${randomBytes(4).toString("hex")}`;

/* ---------- Supabase ---------- */
function supabaseStore(url: string, key: string): Store {
  const base = `${url.replace(/\/$/, "")}/rest/v1`;
  // 새 비밀 키(sb_secret_…)는 apikey 헤더로만 보낸다. 예전 service_role(JWT) 키는 Authorization에도 넣는다
  const headers: Record<string, string> = key.startsWith("sb_")
    ? { apikey: key, "Content-Type": "application/json" }
    : { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
  const req = async (pathAndQuery: string, init: RequestInit = {}) => {
    const res = await fetch(`${base}${pathAndQuery}`, { ...init, headers: { ...headers, ...(init.headers ?? {}) }, cache: "no-store" });
    const text = await res.text();
    if (res.status === 409) {
      if (text.includes("mentor_group_signups")) throw new GroupSignupError("dup");
      throw new SlotTakenError("slot taken");
    }
    if (!res.ok) {
      if (text.includes("mentoring_slot_changed")) throw new SlotChangedError("slot changed");
      const problem = groupProblem(text);
      if (problem) throw new GroupSignupError(problem);
      throw new Error(`Supabase ${res.status}: ${text}`);
    }
    return text ? JSON.parse(text) : null;
  };
  const m = (mentor?: string) => (mentor ? `&mentor=eq.${encodeURIComponent(mentor)}` : "");
  return {
    async allowMentorLoginAttempt(mentor, valid) {
      return (await req("/rpc/allow_mentor_login_attempt", {
        method: "POST",
        body: JSON.stringify({ p_mentor: mentor, p_valid: valid }),
      })) === true;
    },
    async getSchedulePasswordHash(mentor) {
      const rows = await req(`/mentor_schedule_passwords?select=password_hash${m(mentor)}&limit=1`);
      return rows?.[0]?.password_hash ?? null;
    },
    async getMeetingDefaults(mentor) {
      const rows = await req(`/mentor_meeting_defaults?select=place,link${m(mentor)}&limit=1`);
      return { place: rows?.[0]?.place ?? "", link: rows?.[0]?.link ?? "" };
    },
    async setMeetingDefaults(mentor, defaults) {
      await req("/mentor_meeting_defaults", {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates" },
        body: JSON.stringify({ mentor, ...defaults, updated_at: new Date().toISOString() }),
      });
    },
    async setSchedulePasswordHash(mentor, passwordHash) {
      await req("/mentor_schedule_passwords", {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates" },
        body: JSON.stringify({ mentor, password_hash: passwordHash }),
      });
    },
    listAvailability: (mentor) => req(`/availability?select=mentor,date,hour,in_person,remote,project${m(mentor)}&order=date.asc,hour.asc`),
    async saveAvailability(mentor, changes) {
      await req("/rpc/save_mentoring_availability", { method: "POST", body: JSON.stringify({ p_mentor: mentor, p_changes: changes }) });
    },
    async setAvailability(mentor, date, hours, open, project = null, modes = {}) {
      if (!hours.length) return;
      if (open)
        await req(`/availability`, { method: "POST", headers: { Prefer: "resolution=ignore-duplicates" }, body: JSON.stringify(hours.map((hour) => ({ mentor, date, hour, project, in_person: Boolean(modes.in_person), remote: Boolean(modes.remote) }))) });
      else await req(`/availability?mentor=eq.${encodeURIComponent(mentor)}&date=eq.${date}&hour=in.(${hours.join(",")})`, { method: "DELETE" });
    },
    async setAvailabilityMode(mentor, date, hour, mode, enabled) {
      const rows = await req(`/availability?select=hour${m(mentor)}&date=eq.${encodeURIComponent(date)}&hour=eq.${hour}`, {
        method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ [mode]: enabled }),
      });
      return rows.length === 1;
    },
    listBookings: async (mentor) => ((await req(`/bookings?select=*${m(mentor)}&order=date.asc,hour.asc,created_at.desc`)) as Booking[]).map(withDetails),
    async getBookingByToken(token) {
      const rows = await req(`/bookings?select=*&token=eq.${encodeURIComponent(token)}&limit=1`);
      return rows?.[0] ? withDetails(rows[0]) : null;
    },
    listProjects: (mentor) => req(`/mentor_projects?select=*${m(mentor)}&order=created_at.asc`),
    async getProject(id) {
      return (await req(`/mentor_projects?select=*&id=eq.${encodeURIComponent(id)}&limit=1`))?.[0] ?? null;
    },
    async createProject(input) {
      const rows = await req(`/mentor_projects`, { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ ...input, id: newProjectId() }) });
      return rows[0];
    },
    async updateProject(id, patch, mentor) {
      const rows = await req(`/mentor_projects?id=eq.${encodeURIComponent(id)}${m(mentor)}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify(patch) });
      return rows?.[0] ?? null;
    },
    listProposals: (mentor) => req(`/mentor_proposals?select=*${m(mentor)}&order=created_at.desc`),
    listMentoringInquiries: (mentor) => req(`/mentor_inquiries?select=*${m(mentor)}&order=created_at.desc,id.asc`),
    async createMentoringInquiry(input) {
      // 같은 화면에서 두 번 눌러도 한 건만 (id가 같으면 무시). 새로 들어갔으면 true
      const rows = await req("/mentor_inquiries?on_conflict=id", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=representation" }, body: JSON.stringify(input) });
      return Array.isArray(rows) && rows.length > 0;
    },
    listContacts: (mentor) => req(`/mentor_contacts?select=*${m(mentor)}&order=updated_at.desc`),
    async saveContact(input) {
      await req("/mentor_contacts?on_conflict=mentor,email", { method: "POST", headers: { Prefer: "resolution=merge-duplicates" }, body: JSON.stringify({ ...input, updated_at: new Date().toISOString() }) });
    },
    async deleteContact(mentor, id) {
      await req(`/mentor_contacts?id=eq.${encodeURIComponent(id)}${m(mentor)}`, { method: "DELETE" });
    },
    listOffers: (mentor) => req(`/mentor_offers?select=*${m(mentor)}&order=updated_at.desc`),
    async getOfferByToken(token) {
      const rows = await req(`/mentor_offers?select=*&token=eq.${encodeURIComponent(token)}&limit=1`);
      return rows?.[0] ?? null;
    },
    async saveOffer(input) {
      const now = new Date().toISOString();
      const rows = await req(`/mentor_offers?id=eq.${encodeURIComponent(input.id)}${m(input.mentor)}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ title: input.title, data: input.data, profiles: input.profiles, updated_at: now }) });
      if (rows?.[0]) return rows[0];
      const made = await req(`/mentor_offers`, { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ ...input, token: newToken() }) });
      return made[0];
    },
    async deleteOffer(mentor, id) {
      await req(`/mentor_offers?id=eq.${encodeURIComponent(id)}${m(mentor)}`, { method: "DELETE" });
    },
    async listDeals(mentor) {
      try {
        return await req(`/mentor_deals?select=*${m(mentor)}&order=updated_at.desc`);
      } catch (e) {
        // mentor_crm_sales.sql을 실행하기 전: 영업 카드가 없는 것으로 본다
        if (e instanceof Error && /mentor_deals|PGRST205|42P01/.test(e.message)) {
          console.warn("[mentoring] mentor_deals 표가 아직 없습니다. supabase/mentor_crm_sales.sql을 실행해 주세요.");
          return [];
        }
        throw e;
      }
    },
    async saveDeal(input) {
      // 있으면 준 값만 고치고(단계만 옮길 때 등), 없으면 새로 넣는다
      const { id, mentor, ...patch } = input;
      const rows = await req(`/mentor_deals?id=eq.${encodeURIComponent(id)}${m(mentor)}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ ...patch, updated_at: new Date().toISOString() }) });
      if (!rows?.[0]) await req(`/mentor_deals`, { method: "POST", body: JSON.stringify(input) });
    },
    async deleteDeal(mentor, id) {
      await req(`/mentor_deals?id=eq.${encodeURIComponent(id)}${m(mentor)}`, { method: "DELETE" });
    },
    listPmfMembers: () => req(`/mentor_pmf_members?select=*&order=created_at.desc`),
    async savePmfMember(input) {
      const { id, email, ...patch } = input;
      const rows = await req(`/mentor_pmf_members?email=eq.${encodeURIComponent(email)}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ ...patch, updated_at: new Date().toISOString() }) });
      if (!rows?.[0]) await req(`/mentor_pmf_members`, { method: "POST", body: JSON.stringify({ id, email, ...patch }) });
    },
    async deletePmfMember(email) {
      await req(`/mentor_pmf_members?email=eq.${encodeURIComponent(email)}`, { method: "DELETE" });
    },
    listPmfRequests(email) {
      // 값에 점·@가 있으므로 큰따옴표로 감싼다
      const q = encodeURIComponent(`"${email}"`);
      return req(`/mentor_pmf_requests?select=*&or=(from_email.eq.${q},to_email.eq.${q})&order=created_at.desc&limit=500`);
    },
    async createPmfRequest(input) {
      await req(`/mentor_pmf_requests`, { method: "POST", body: JSON.stringify(input) });
    },
    async updatePmfRequest(id, patch) {
      await req(`/mentor_pmf_requests?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(patch) });
    },
    async allowPmfLink(email, gapSeconds) {
      const since = new Date(Date.now() - gapSeconds * 1000).toISOString();
      const rows = await req(`/mentor_pmf_links?select=sent_at&email=eq.${encodeURIComponent(email)}&limit=1`);
      if (rows?.[0] && rows[0].sent_at > since) return false;
      await req(`/mentor_pmf_links?on_conflict=email`, { method: "POST", headers: { Prefer: "resolution=merge-duplicates" }, body: JSON.stringify({ email, sent_at: new Date().toISOString() }) });
      return true;
    },
    listMailQueue(mentor) {
      const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
      return req(`/mentor_mail_queue?select=${QUEUE_ROW_COLUMNS}${m(mentor)}&send_at=gte.${encodeURIComponent(since)}&order=send_at.desc&limit=500`);
    },
    async getQueuedMail(id, mentor) {
      const rows = await req(`/mentor_mail_queue?select=*&id=eq.${encodeURIComponent(id)}${m(mentor)}&limit=1`);
      return rows?.[0] ?? null;
    },
    async enqueueMail(input) {
      if (!input.dedupe) {
        await req(`/mentor_mail_queue`, { method: "POST", body: JSON.stringify(input) });
        return true;
      }
      const rows = await req(`/mentor_mail_queue?on_conflict=dedupe`, { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=representation" }, body: JSON.stringify(input) });
      return Boolean(rows?.length);
    },
    dueMail(now, limit) {
      return req(`/mentor_mail_queue?select=*&status=eq.scheduled&send_at=lte.${encodeURIComponent(now)}&order=send_at.asc&limit=${limit}`);
    },
    async updateQueuedMail(id, patch, opts = {}) {
      const rows = await req(`/mentor_mail_queue?id=eq.${encodeURIComponent(id)}${m(opts.mentor)}${opts.from ? `&status=eq.${opts.from}` : ""}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify(patch) });
      return rows?.[0] ?? null;
    },
    async getMailSettings(mentor) {
      const rows = await req(`/mentor_mail_settings?select=reminder,reminder_hour${m(mentor)}&limit=1`);
      return rows?.[0] ? { reminder: rows[0].reminder, reminder_hour: rows[0].reminder_hour } : { ...DEFAULT_MAIL_SETTINGS };
    },
    async saveMailSettings(mentor, settings) {
      await req(`/mentor_mail_settings?on_conflict=mentor`, { method: "POST", headers: { Prefer: "resolution=merge-duplicates" }, body: JSON.stringify({ mentor, ...settings, updated_at: new Date().toISOString() }) });
    },
    async updateMentoringInquiry(mentor, id, patch) {
      await req(`/mentor_inquiries?id=eq.${encodeURIComponent(id)}${m(mentor)}`, { method: "PATCH", body: JSON.stringify(patch) });
    },
    async getProposalByToken(token) {
      const rows = await req(`/mentor_proposals?select=*&token=eq.${encodeURIComponent(token)}&limit=1`);
      return rows?.[0] ?? null;
    },
    async createProposal(input) {
      const rows = await req(`/mentor_proposals`, { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ ...input, token: newToken() }) });
      return rows[0];
    },
    async updateProposal(id, patch, mentor) {
      const rows = await req(`/mentor_proposals?id=eq.${encodeURIComponent(id)}${m(mentor)}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify(patch) });
      return rows?.[0] ?? null;
    },
    async createBooking(input) {
      const rows = await req(`/bookings`, { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ ...input, token: newToken() }) });
      return rows[0];
    },
    async updateBooking(id, patch, mentor) {
      const rows = await req(`/bookings?id=eq.${encodeURIComponent(id)}${m(mentor)}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify(patch) });
      return rows?.[0] ?? null;
    },
    async listGroupSignups(mentor) {
      try {
        return await req(`/mentor_group_signups?select=*${m(mentor)}&order=created_at.asc`);
      } catch (e) {
        // mentor_group_mentoring.sql을 실행하기 전: 그룹 신청이 없는 것으로 본다
        if (e instanceof Error && /mentor_group_signups|PGRST205|42P01/.test(e.message)) {
          console.warn("[mentoring] mentor_group_signups 표가 아직 없습니다. supabase/mentor_group_mentoring.sql을 실행해 주세요.");
          return [];
        }
        throw e;
      }
    },
    async createGroupSignup(input) {
      const rows = await req(`/mentor_group_signups`, { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ ...input, token: newToken() }) });
      return rows[0];
    },
    async updateGroupSignup(id, patch, mentor) {
      const rows = await req(`/mentor_group_signups?id=eq.${encodeURIComponent(id)}${m(mentor)}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify(patch) });
      return rows?.[0] ?? null;
    },
  };
}

/* ---------- 개발용 임시 저장소 ---------- */
type FileData = { availability: Avail[]; bookings: Booking[]; proposals?: Proposal[]; projects?: Project[]; groupSignups?: GroupSignup[]; inquiries?: MentoringInquiry[]; contacts?: StoredContact[]; offers?: Offer[]; deals?: Deal[]; pmfMembers?: PmfMember[]; pmfRequests?: PmfRequest[]; pmfLinks?: Record<string, string>; mailQueue?: QueuedMail[]; mailSettings?: Record<string, MailSettings> };
const FILE = path.join(process.cwd(), ".data", "mentoring.json");
const PASSWORD_DIR = path.join(path.dirname(FILE), "mentor-schedule-passwords");
const passwordFile = (mentor: string) => path.join(PASSWORD_DIR, `${encodeURIComponent(mentor)}.txt`);
const defaultsFile = (mentor: string) => path.join(path.dirname(FILE), "mentor-meeting-defaults", `${encodeURIComponent(mentor)}.json`);
const LOGIN_DIR = path.join(path.dirname(FILE), "mentor-login-attempts");
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_LOGIN_FAILURES = 5;
type LoginAttempts = { started: number; failures: number };

function readPrivateFile(file: string) {
  try {
    // React development traces may serialize the resolved value of an asynchronous file read.
    return readFileSync(file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

export async function writePrivateFile(target: string, content: string | Buffer) {
  const temporary = `${target}.${randomUUID()}.tmp`;
  await fs.mkdir(path.dirname(target), { recursive: true });
  try {
    await fs.writeFile(temporary, content, { encoding: "utf8", flag: "wx", mode: 0o600 });
    await fs.rename(temporary, target);
  } finally {
    await fs.rm(temporary, { force: true });
  }
}

// The development server can load the action and page in separate bundles of the same process.
const devGlobal = globalThis as typeof globalThis & { onairMentoringWrites?: Map<string, Promise<unknown>> };

async function withFileWrite<T>(file: string, update: () => Promise<T>) {
  const writes = (devGlobal.onairMentoringWrites ??= new Map());
  const pending = (writes.get(file)?.catch(() => undefined) ?? Promise.resolve()).then(update);
  writes.set(file, pending);
  try {
    return await pending;
  } finally {
    if (writes.get(file) === pending) writes.delete(file);
  }
}

function allowMentorLoginAttempt(mentor: string, valid: boolean) {
  const file = path.join(LOGIN_DIR, `${encodeURIComponent(mentor)}.json`);
  return withFileWrite(file, async () => {
    const stored = readPrivateFile(file);
    const previousAttempts: LoginAttempts | null = stored ? JSON.parse(stored) : null;
    const now = Date.now();
    const active = previousAttempts && now - previousAttempts.started < LOGIN_WINDOW_MS ? previousAttempts : null;
    if (active && active.failures >= MAX_LOGIN_FAILURES) return false;

    const next = valid ? { started: now, failures: 0 } : { started: active?.started ?? now, failures: (active?.failures ?? 0) + 1 };
    await writePrivateFile(file, JSON.stringify(next));
    return true;
  });
}

function readFile(): FileData {
  const stored = readPrivateFile(FILE);
  if (stored !== null) {
    const d: FileData = JSON.parse(stored);
    // 멘토 구분 이전에 만든 데이터는 기본 멘토로
    d.availability = d.availability.map((a) => ({ ...a, mentor: a.mentor ?? SEED_MENTOR, project: a.project ?? null }));
    d.bookings = d.bookings.map((b) => ({
      ...b,
      mentor: b.mentor ?? SEED_MENTOR,
      meeting_mode: b.meeting_mode ?? null,
      project: b.project ?? null,
      session_no: b.session_no ?? null,
      session_done: b.session_done ?? false,
      meeting_place: b.meeting_place ?? "",
      meeting_link: b.meeting_link ?? "",
    }));
    return d;
  }
  const seed: FileData = {
    availability: SEED_DATES.flatMap((date) => SEED_HOURS.map((hour) => ({ mentor: SEED_MENTOR, date, hour }))),
    bookings: [],
  };
  mkdirSync(path.dirname(FILE), { recursive: true });
  writeFileSync(FILE, JSON.stringify(seed, null, 2), { mode: 0o600 });
  return seed;
}
function writeFile(data: FileData) {
  return writePrivateFile(FILE, JSON.stringify(data, null, 2));
}
const byDate = (a: { date: string; hour: number }, b: { date: string; hour: number }) => a.date.localeCompare(b.date) || a.hour - b.hour;
function fileStore(): Store {
  return {
    allowMentorLoginAttempt,
    getSchedulePasswordHash: async (mentor) => readPrivateFile(passwordFile(mentor)),
    setSchedulePasswordHash: (mentor, passwordHash) => writePrivateFile(passwordFile(mentor), passwordHash),
    async getMeetingDefaults(mentor) {
      const stored = readPrivateFile(defaultsFile(mentor));
      const d = stored ? (JSON.parse(stored) as Partial<MeetingDefaults>) : {};
      return { place: d.place ?? "", link: d.link ?? "" };
    },
    setMeetingDefaults: (mentor, defaults) => writePrivateFile(defaultsFile(mentor), JSON.stringify(defaults)),
    async listAvailability(mentor) {
      return readFile().availability.filter((a) => !mentor || a.mentor === mentor).sort(byDate);
    },
    saveAvailability(mentor, changes) {
      return withFileWrite(FILE, async () => {
        const data = readFile();
        const slots = new Map(data.availability.filter((a) => a.mentor === mentor).map((a) => [availabilityKey(a.date, a.hour), a]));
        const busy = new Set(data.bookings.filter((b) => b.mentor === mentor && active(b.status)).map((b) => availabilityKey(b.date, b.hour)));
        const projects = new Set(data.projects?.filter((p) => p.mentor === mentor && p.status === "active").map((p) => p.id));

        for (const { date, hour, before, after } of changes) {
          const key = availabilityKey(date, hour);
          const saved = availabilitySettings(slots.get(key));
          if (sameAvailability(saved, after)) continue;
          if (!sameAvailability(saved, before) || busy.has(key)) throw new SlotChangedError("slot changed");
          if (after?.project && after.project !== saved?.project && !projects.has(after.project)) throw new SlotChangedError("project changed");
          if (after) slots.set(key, { mentor, date, hour, ...after });
          else slots.delete(key);
        }

        data.availability = [...data.availability.filter((a) => a.mentor !== mentor), ...slots.values()];
        await writeFile(data);
      });
    },
    async setAvailability(mentor, date, hours, open, project = null, modes = {}) {
      if (!hours.length) return;
      await withFileWrite(FILE, async () => {
        const d = readFile();
        const sameDay = (entry: Avail) => entry.mentor === mentor && entry.date === date;
        if (open) {
          const existing = new Set(d.availability.filter(sameDay).map((entry) => entry.hour));
          d.availability.push(...hours.filter((hour) => !existing.has(hour)).map((hour) => ({ mentor, date, hour, project, ...modes })));
        } else {
          const busy = new Set(d.bookings.filter((b) => sameDay(b) && active(b.status)).map((b) => b.hour));
          d.availability = d.availability.filter((entry) => !sameDay(entry) || !hours.includes(entry.hour) || busy.has(entry.hour));
        }
        await writeFile(d);
      });
    },
    setAvailabilityMode(mentor, date, hour, mode, enabled) {
      return withFileWrite(FILE, async () => {
        const d = readFile();
        const sameTime = (entry: Avail) => entry.mentor === mentor && entry.date === date && entry.hour === hour;
        const slot = d.availability.find(sameTime);
        if (!slot || d.bookings.some((b) => sameTime(b) && active(b.status))) return false;
        slot[mode] = enabled;
        await writeFile(d);
        return true;
      });
    },
    async listBookings(mentor) {
      return readFile().bookings.filter((b) => !mentor || b.mentor === mentor).sort(byDate);
    },
    async getBookingByToken(token) {
      return readFile().bookings.find((b) => b.token === token) ?? null;
    },
    async listProjects(mentor) {
      return (readFile().projects ?? []).filter((x) => !mentor || x.mentor === mentor).sort((a, b) => a.created_at.localeCompare(b.created_at));
    },
    async getProject(id) {
      return (readFile().projects ?? []).find((project) => project.id === id) ?? null;
    },
    createProject(input) {
      return withFileWrite(FILE, async () => {
        const d = readFile();
        const x: Project = { ...input, id: newProjectId(), status: "active", created_at: new Date().toISOString(), completed_at: null };
        (d.projects ??= []).push(x);
        await writeFile(d);
        return x;
      });
    },
    updateProject(id, patch, mentor) {
      return withFileWrite(FILE, async () => {
        const d = readFile();
        const x = (d.projects ?? []).find((y) => y.id === id && (!mentor || y.mentor === mentor));
        if (!x) return null;
        Object.assign(x, patch);
        await writeFile(d);
        return x;
      });
    },
    async listProposals(mentor) {
      return (readFile().proposals ?? []).filter((x) => !mentor || x.mentor === mentor).sort((a, b) => b.created_at.localeCompare(a.created_at));
    },
    async listMentoringInquiries(mentor) {
      return (readFile().inquiries ?? []).filter((entry) => entry.mentor === mentor).sort((a, b) => b.created_at.localeCompare(a.created_at) || a.id.localeCompare(b.id));
    },
    createMentoringInquiry(input) {
      return withFileWrite(FILE, async () => {
        const data = readFile();
        const inquiries = (data.inquiries ??= []);
        if (inquiries.some((entry) => entry.id === input.id)) return false;
        inquiries.push({ ...input, note: "", status: "requested", created_at: new Date().toISOString() });
        await writeFile(data);
        return true;
      });
    },
    async listContacts(mentor) {
      return (readFile().contacts ?? []).filter((c) => c.mentor === mentor).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
    },
    saveContact(input) {
      return withFileWrite(FILE, async () => {
        const data = readFile();
        const list = (data.contacts ??= []);
        const now = new Date().toISOString();
        const i = list.findIndex((c) => c.mentor === input.mentor && c.email.toLowerCase() === input.email.toLowerCase());
        if (i >= 0) list[i] = { ...list[i], ...input, id: list[i].id, updated_at: now };
        else list.push({ org: "", person: "", title: "", phone: "", item: "", tags: [], met: "", traits: "", address: "", expertise: "", extension: "", unsubscribed_at: null, next_at: null, next_text: "", logs: [], ...input, created_at: now, updated_at: now });
        await writeFile(data);
      });
    },
    deleteContact(mentor, id) {
      return withFileWrite(FILE, async () => {
        const data = readFile();
        data.contacts = (data.contacts ?? []).filter((c) => !(c.mentor === mentor && c.id === id));
        await writeFile(data);
      });
    },
    async listOffers(mentor) {
      return (readFile().offers ?? []).filter((o) => o.mentor === mentor).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
    },
    async getOfferByToken(token) {
      return (readFile().offers ?? []).find((o) => o.token === token) ?? null;
    },
    saveOffer(input) {
      return withFileWrite(FILE, async () => {
        const data = readFile();
        const list = (data.offers ??= []);
        const now = new Date().toISOString();
        const i = list.findIndex((o) => o.id === input.id && o.mentor === input.mentor);
        const next: Offer = i >= 0 ? { ...list[i], ...input, updated_at: now } : { ...input, token: newToken(), created_at: now, updated_at: now };
        if (i >= 0) list[i] = next;
        else list.push(next);
        await writeFile(data);
        return next;
      });
    },
    deleteOffer(mentor, id) {
      return withFileWrite(FILE, async () => {
        const data = readFile();
        data.offers = (data.offers ?? []).filter((o) => !(o.mentor === mentor && o.id === id));
        await writeFile(data);
      });
    },
    async listDeals(mentor) {
      return (readFile().deals ?? []).filter((d) => d.mentor === mentor).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
    },
    saveDeal(input) {
      return withFileWrite(FILE, async () => {
        const data = readFile();
        const list = (data.deals ??= []);
        const now = new Date().toISOString();
        const i = list.findIndex((d) => d.id === input.id && d.mentor === input.mentor);
        if (i >= 0) list[i] = { ...list[i], ...input, updated_at: now };
        else list.push({ title: "", org: "", contact: "", stage: "lead", amount: null, expected: "", offer: null, project: null, note: "", lost_reason: "", history: [], ...input, created_at: now, updated_at: now });
        await writeFile(data);
      });
    },
    deleteDeal(mentor, id) {
      return withFileWrite(FILE, async () => {
        const data = readFile();
        data.deals = (data.deals ?? []).filter((d) => !(d.mentor === mentor && d.id === id));
        await writeFile(data);
      });
    },
    async listPmfMembers() {
      return [...(readFile().pmfMembers ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at));
    },
    savePmfMember(input) {
      return withFileWrite(FILE, async () => {
        const data = readFile();
        const list = (data.pmfMembers ??= []);
        const now = new Date().toISOString();
        const i = list.findIndex((x) => x.email === input.email);
        if (i >= 0) list[i] = { ...list[i], ...input, id: list[i].id, updated_at: now };
        else list.push({ company: "", title: "", item: "", target: "", career: "", ask: "", offer: "", formats: [], phone: "", status: "active", ...input, created_at: now, updated_at: now });
        await writeFile(data);
      });
    },
    deletePmfMember(email) {
      return withFileWrite(FILE, async () => {
        const data = readFile();
        data.pmfMembers = (data.pmfMembers ?? []).filter((x) => x.email !== email);
        await writeFile(data);
      });
    },
    async listPmfRequests(email) {
      return (readFile().pmfRequests ?? []).filter((r) => r.from_email === email || r.to_email === email).sort((a, b) => b.created_at.localeCompare(a.created_at));
    },
    createPmfRequest(input) {
      return withFileWrite(FILE, async () => {
        const data = readFile();
        const list = (data.pmfRequests ??= []);
        if (list.some((r) => r.status === "requested" && r.from_email === input.from_email && r.to_email === input.to_email)) throw new Error("duplicate pmf request");
        list.push({ ...input, status: "requested", reply: "", created_at: new Date().toISOString(), decided_at: null });
        await writeFile(data);
      });
    },
    updatePmfRequest(id, patch) {
      return withFileWrite(FILE, async () => {
        const data = readFile();
        const r = data.pmfRequests?.find((x) => x.id === id);
        if (r) Object.assign(r, patch);
        await writeFile(data);
      });
    },
    allowPmfLink(email, gapSeconds) {
      return withFileWrite(FILE, async () => {
        const data = readFile();
        const links = (data.pmfLinks ??= {});
        const last = links[email];
        if (last && Date.now() - Date.parse(last) < gapSeconds * 1000) return false;
        links[email] = new Date().toISOString();
        await writeFile(data);
        return true;
      });
    },
    async listMailQueue(mentor) {
      const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
      return (readFile().mailQueue ?? [])
        .filter((q) => q.mentor === mentor && q.send_at >= since)
        .sort((a, b) => b.send_at.localeCompare(a.send_at))
        .map(({ html: _html, attachments: _attachments, ...row }) => row);
    },
    async getQueuedMail(id, mentor) {
      return (readFile().mailQueue ?? []).find((q) => q.id === id && (!mentor || q.mentor === mentor)) ?? null;
    },
    enqueueMail(input) {
      return withFileWrite(FILE, async () => {
        const data = readFile();
        const list = (data.mailQueue ??= []);
        if (input.dedupe && list.some((q) => q.dedupe === input.dedupe)) return false;
        list.push({ ...input, status: "scheduled", error: "", tries: 0, created_at: new Date().toISOString(), sent_at: null });
        await writeFile(data);
        return true;
      });
    },
    async dueMail(now, limit) {
      return (readFile().mailQueue ?? []).filter((q) => q.status === "scheduled" && q.send_at <= now).sort((a, b) => a.send_at.localeCompare(b.send_at)).slice(0, limit);
    },
    updateQueuedMail(id, patch, opts = {}) {
      return withFileWrite(FILE, async () => {
        const data = readFile();
        const q = data.mailQueue?.find((x) => x.id === id && (!opts.mentor || x.mentor === opts.mentor) && (!opts.from || x.status === opts.from));
        if (!q) return null;
        Object.assign(q, patch);
        await writeFile(data);
        return { ...q };
      });
    },
    async getMailSettings(mentor) {
      return { ...DEFAULT_MAIL_SETTINGS, ...(readFile().mailSettings?.[mentor] ?? {}) };
    },
    saveMailSettings(mentor, settings) {
      return withFileWrite(FILE, async () => {
        const data = readFile();
        (data.mailSettings ??= {})[mentor] = settings;
        await writeFile(data);
      });
    },
    updateMentoringInquiry(mentor, id, patch) {
      return withFileWrite(FILE, async () => {
        const data = readFile();
        const entry = data.inquiries?.find((item) => item.id === id && item.mentor === mentor);
        if (!entry) return;
        Object.assign(entry, patch);
        await writeFile(data);
      });
    },
    async getProposalByToken(token) {
      return (readFile().proposals ?? []).find((x) => x.token === token) ?? null;
    },
    createProposal(input) {
      return withFileWrite(FILE, async () => {
        const d = readFile();
        const x: Proposal = { ...input, id: randomUUID(), token: newToken(), status: "requested", mentor_note: "", booking_token: null, created_at: new Date().toISOString(), decided_at: null };
        (d.proposals ??= []).push(x);
        await writeFile(d);
        return x;
      });
    },
    updateProposal(id, patch, mentor) {
      return withFileWrite(FILE, async () => {
        const d = readFile();
        const x = (d.proposals ?? []).find((y) => y.id === id && (!mentor || y.mentor === mentor));
        if (!x) return null;
        Object.assign(x, patch);
        await writeFile(d);
        return x;
      });
    },
    createBooking(input) {
      return withFileWrite(FILE, async () => {
        const d = readFile();
        const sameTime = (entry: Avail) => entry.mentor === input.mentor && entry.date === input.date && entry.hour === input.hour;
        const slot = d.availability.find(sameTime);
        if (!slot || (slot.project ?? null) !== (input.project ?? null) || !allowsMeetingMode(slot, input.meeting_mode)) {
          throw new SlotChangedError("slot changed");
        }
        if (d.bookings.some((b) => sameTime(b) && active(b.status))) throw new SlotTakenError("slot taken");
        const b: Booking = { ...input, id: randomUUID(), token: newToken(), status: "requested", mentor_note: "", meeting_place: input.meeting_place ?? "", meeting_link: input.meeting_link ?? "", project: input.project ?? null, session_no: input.session_no ?? null, session_done: false, created_at: new Date().toISOString(), decided_at: null };
        d.bookings.push(b);
        await writeFile(d);
        return b;
      });
    },
    updateBooking(id, patch, mentor) {
      return withFileWrite(FILE, async () => {
        const d = readFile();
        const b = d.bookings.find((x) => x.id === id && (!mentor || x.mentor === mentor));
        if (!b) return null;
        Object.assign(b, patch);
        await writeFile(d);
        return b;
      });
    },
    async listGroupSignups(mentor) {
      return (readFile().groupSignups ?? []).filter((x) => x.mentor === mentor).sort((a, b) => a.created_at.localeCompare(b.created_at));
    },
    createGroupSignup(input) {
      return withFileWrite(FILE, async () => {
        const d = readFile();
        const x: GroupSignup = { ...input, id: randomUUID(), token: newToken(), status: "confirmed", mail_log: [], created_at: new Date().toISOString(), cancelled_at: null };
        checkGroupSeat(d, x);
        (d.groupSignups ??= []).push(x);
        await writeFile(d);
        return x;
      });
    },
    updateGroupSignup(id, patch, mentor) {
      return withFileWrite(FILE, async () => {
        const d = readFile();
        const x = (d.groupSignups ?? []).find((y) => y.id === id && y.mentor === mentor);
        if (!x) return null;
        const next = { ...x, ...patch };
        if (next.status === "confirmed" && (x.status !== "confirmed" || x.group_id !== next.group_id)) checkGroupSeat(d, next);
        Object.assign(x, patch);
        await writeFile(d);
        return x;
      });
    },
  };
}

/** 임시 저장소용: Supabase 트리거(mentor_group_signup_check)와 같은 확인 */
function checkGroupSeat(d: FileData, x: GroupSignup) {
  const project = (d.projects ?? []).find((p) => p.id === x.project);
  const group = project?.groups?.find((g) => g.id === x.group_id);
  if (!project || !group) throw new GroupSignupError("missing");
  const live = (d.groupSignups ?? []).filter((y) => y.project === x.project && y.status === "confirmed" && y.id !== x.id);
  const same = (y: GroupSignup) => y.email.trim().toLowerCase() === x.email.trim().toLowerCase();
  if (live.some((y) => y.group_id === x.group_id && same(y))) throw new GroupSignupError("dup");
  if (live.filter((y) => y.group_id === x.group_id).length >= group.capacity) throw new GroupSignupError("full");
  if (live.filter(same).length >= (project.group_pick ?? 1)) throw new GroupSignupError("limit");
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
