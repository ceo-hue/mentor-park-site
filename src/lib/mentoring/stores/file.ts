import { isDeepStrictEqual } from "node:util";
import { randomUUID } from "node:crypto";
import { mkdirSync, promises as fs, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { teamKey, allowsMeetingMode, slotCapacity, slotSplit, splitStarts, SEED_DATES, SEED_HOURS, type Booking, type GroupSignup, type MeetingDefaults, type Project, type Proposal } from "../config";
import { availabilityKey, availabilitySettings, sameAvailability } from "../availability";
import type { MentoringInquiry } from "../inquiries";
import type { StoredContact } from "../contacts";
import type { Offer } from "../offer";
import type { Deal } from "../deals";
import type { PersonalEvent } from "../personal";
import type { PmfMember, PmfRequest } from "../pmf";
import type { NetworkLink } from "../network";
import { DEFAULT_MAIL_SETTINGS, type MailSettings, type QueuedMail } from "../mailQueue";
import type { ProfileData } from "../profileData";
import type { CompanyProfile } from "../company";
import { SlotTakenError, SlotChangedError, GroupSignupError, type Avail, type Store, type PushSubscriptionRow, SEED_MENTOR, newToken, active, newProjectId } from "./shared";
import type { ShowPost, ShowResponse } from "../../pmf/showroom";
import type { SiteVisit } from "../../site/visits";
import type { SiteOverride } from "../../site/overrides";
import { isPaperId, PAPER_BY, type SurveyResponse } from "../../site/survey-form";
import type { StoredMentorPassword } from "../mentor-passwords";

/** 개발용 임시 저장소: .data/mentoring.json */

type SearchCount = import("@/lib/support/searches").SearchCount;
type FileData = { availability: Avail[]; bookings: Booking[]; proposals?: Proposal[]; projects?: Project[]; groupSignups?: GroupSignup[]; inquiries?: MentoringInquiry[]; contacts?: StoredContact[]; offers?: Offer[]; deals?: Deal[]; personalEvents?: PersonalEvent[]; pushSubscriptions?: PushSubscriptionRow[]; calendarKeys?: Record<string, string>; pmfMembers?: PmfMember[]; pmfRequests?: PmfRequest[]; pmfLinks?: Record<string, string>; mailQueue?: QueuedMail[]; mailSettings?: Record<string, MailSettings>; profiles?: Record<string, { data: ProfileData | null; photo: string | null; photo_at: string | null; updated_at: string }>; companies?: Record<string, CompanyProfile> ; siteVisits?: SiteVisit[]; searches?: SearchCount[]; views?: Record<string, number>; viewMarks?: string[]; siteOverrides?: SiteOverride[]; surveyResponses?: (SurveyResponse & { visitor: string; created_at: string })[]; mentorPasswords?: StoredMentorPassword[]; networkLinks?: NetworkLink[] };
const FILE = path.join(process.cwd(), ".data", "mentoring.json");
/** 정부지원사업 자동 수집 묶음 (멘토링 자료와 따로 둔다) */
const FEED_FILE = path.join(process.cwd(), ".data", "support-feed.json");
const SHOW_FILE = path.join(process.cwd(), ".data", "pmf-showroom.json");
type ShowFile = { posts: ShowPost[]; responses: ShowResponse[] };
const readShow = (): ShowFile => { const s = readPrivateFile(SHOW_FILE); return s === null ? { posts: [], responses: [] } : JSON.parse(s); };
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
    // 윈도우에서는 다른 요청이 읽는 순간 파일을 바꾸지 못할 때가 있다
    for (let left = 5; ; left--) {
      try { await fs.rename(temporary, target); break; }
      catch (e) { if (!left || !/EPERM|EBUSY|EACCES/.test(String((e as NodeJS.ErrnoException).code))) throw e; await new Promise(r => setTimeout(r, 30)); }
    }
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
export function fileStore(): Store {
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
    async listRequesterProjects(owner,verifiedEmail) {
      return (readFile().inquiries??[]).filter(q=>q.kind==="project" && !q.details?.event &&
        (q.details?.requester != null ? q.details.requester===owner : verifiedEmail!==null && teamKey(q.email)===verifiedEmail))
        .map(({id,kind,email,message,created_at,status,details})=>({id,kind,email,message,created_at,status,details}));
    },
    async listProjectInquiries() {
      return (readFile().inquiries??[]).filter(q=>q.kind==="project" && !q.details?.event)
        .sort((a,b)=>b.created_at.localeCompare(a.created_at));
    },
    async listAssignedProjects(slug) {
      return (readFile().inquiries??[]).filter(q=>q.kind==="project" && !q.details?.event && q.details?.assignment?.members.includes(slug))
        .sort((a,b)=>b.created_at.localeCompare(a.created_at))
        .map(({id,kind,status,details})=>({id,kind,status,details}));
    },
    async getProjectForMail(id) {
      const row=readFile().inquiries?.find(q=>q.id===id && q.kind==="project" && !q.details?.event);
      return row ? {id,mentor:row.mentor,email:row.email,name:row.name,organization:row.organization,details:row.details} : null;
    },
    async projectMailStates(keys) {
      const wanted=new Set(keys);
      return (readFile().mailQueue??[]).flatMap(q=>q.dedupe&&wanted.has(q.dedupe)?[{dedupe:q.dedupe,status:q.status}]:[]);
    },
    assignProjectInquiry(id,assignment) {
      return withFileWrite(FILE,async()=>{
        const data=readFile();
        const row=data.inquiries?.find(q=>q.id===id && q.kind==="project" && !q.details?.event);
        if(!row || (row.details?.assignment?.version??0)!==assignment.version-1) return false;
        row.details={...row.details,assignment};
        await writeFile(data);
        return true;
      });
    },
    saveProjectQuote(id,quote) {
      return withFileWrite(FILE,async()=>{
        const data=readFile();
        const row=data.inquiries?.find(q=>q.id===id && q.kind==="project" && !q.details?.event);
        if(!row || (row.details?.quote?.version??0)!==quote.version-1) return false;
        row.details={...row.details,quote};
        await writeFile(data);
        return true;
      });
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
    async listEventRequests(event) {
      return (readFile().inquiries ?? []).filter((q) => q.details?.event === event).sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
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
        else list.push({ org: "", person: "", title: "", phone: "", item: "", tags: [], met: "", traits: "", relation: "", address: "", expertise: "", extension: "", unsubscribed_at: null, next_at: null, next_text: "", logs: [], ...input, created_at: now, updated_at: now });
        await writeFile(data);
      });
    },
    commitEventRequests(event, before, after) {
      return withFileWrite(FILE, async () => {
        const data = readFile();
        const all = data.inquiries ??= [];
        const current = all.filter(q => q.details?.event === event)
          .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
        if (!isDeepStrictEqual(current, before)) return false;
        const changes = new Map(after.map(q => [q.id, q]));
        if (changes.size !== after.length || after.some(q => q.details?.event !== event) ||
            current.some(q => !changes.has(q.id)) || all.some(q => q.details?.event !== event && changes.has(q.id))) return false;
        data.inquiries = all.map(q => {
          const updated = changes.get(q.id);
          changes.delete(q.id);
          return updated ?? q;
        });
        data.inquiries.push(...changes.values());
        await writeFile(data);
        return true;
      });
    },
    deleteContact(mentor, id) {
      return withFileWrite(FILE, async () => {
        const data = readFile();
        data.contacts = (data.contacts ?? []).filter((c) => !(c.mentor === mentor && c.id === id));
        await writeFile(data);
      });
    },
    changeContactEmail(mentor, id, email, oldEmails) {
      return withFileWrite(FILE, async () => {
        const data = readFile();
        const c = (data.contacts ?? []).find((x) => x.mentor === mentor && x.id === id);
        if (!c) return;
        Object.assign(c, { email, old_emails: oldEmails, updated_at: new Date().toISOString() });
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
    async listPushSubscriptions(mentor) {
      return (readFile().pushSubscriptions ?? []).filter((x) => x.mentor === mentor);
    },
    savePushSubscription(input) {
      return withFileWrite(FILE, async () => {
        const data = readFile();
        const list = (data.pushSubscriptions ??= []).filter((x) => !(x.mentor === input.mentor && x.endpoint === input.endpoint));
        data.pushSubscriptions = [...list, { ...input, created_at: new Date().toISOString() }];
        await writeFile(data);
      });
    },
    deletePushSubscription(mentor, endpoint) {
      return withFileWrite(FILE, async () => {
        const data = readFile();
        data.pushSubscriptions = (data.pushSubscriptions ?? []).filter((x) => !(x.mentor === mentor && x.endpoint === endpoint));
        await writeFile(data);
      });
    },
    async getCalendarKey(mentor) {
      return readFile().calendarKeys?.[mentor] ?? null;
    },
    setCalendarKey(mentor, key) {
      return withFileWrite(FILE, async () => {
        const data = readFile();
        const keys = { ...(data.calendarKeys ?? {}) };
        if (key) keys[mentor] = key;
        else delete keys[mentor];
        data.calendarKeys = keys;
        await writeFile(data);
      });
    },
    async listPersonalEvents(mentor) {
      return (readFile().personalEvents ?? []).filter((e) => e.mentor === mentor);
    },
    savePersonalEvent(input) {
      return withFileWrite(FILE, async () => {
        const data = readFile();
        const list = (data.personalEvents ??= []);
        const now = new Date().toISOString();
        const i = list.findIndex((e) => e.id === input.id && e.mentor === input.mentor);
        if (i >= 0) list[i] = { ...list[i], ...input, updated_at: now };
        else list.push({ ...input, created_at: now, updated_at: now });
        await writeFile(data);
      });
    },
    deletePersonalEvent(mentor, id) {
      return withFileWrite(FILE, async () => {
        const data = readFile();
        data.personalEvents = (data.personalEvents ?? []).filter((e) => !(e.mentor === mentor && e.id === id));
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
    async listAllInquiries() {
      return [...(readFile().inquiries ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at) || a.id.localeCompare(b.id));
    },
    async listAllContacts() {
      return [...(readFile().contacts ?? [])].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
    },
    async listAllGroupSignups() {
      return [...(readFile().groupSignups ?? [])].sort((a, b) => a.created_at.localeCompare(b.created_at));
    },
    async listAllPmfRequests() {
      return [...(readFile().pmfRequests ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at));
    },
    async listNetworkLinks() {
      return [...(readFile().networkLinks ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at));
    },
    saveNetworkLink(link) {
      return withFileWrite(FILE, async () => {
        const data = readFile();
        const list = (data.networkLinks ??= []);
        const i = list.findIndex((x) => x.id === link.id);
        if (i >= 0) list[i] = { ...list[i], ...link };
        else list.push({ ...link, created_at: new Date().toISOString() });
        await writeFile(data);
      });
    },
    deleteNetworkLink(id) {
      return withFileWrite(FILE, async () => {
        const data = readFile();
        data.networkLinks = (data.networkLinks ?? []).filter((x) => x.id !== id);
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
    async listProfiles() {
      return Object.entries(readFile().profiles ?? {}).map(([mentor, x]) => ({ mentor, data: x.data, photo_at: x.photo_at, updated_at: x.updated_at }));
    },
    saveProfile(mentor, data) {
      return withFileWrite(FILE, async () => {
        const all = readFile();
        const x = ((all.profiles ??= {})[mentor] ??= { data: null, photo: null, photo_at: null, updated_at: "" });
        Object.assign(x, { data, updated_at: new Date().toISOString() });
        await writeFile(all);
      });
    },
    async getProfilePhoto(mentor) {
      return readFile().profiles?.[mentor]?.photo ?? null;
    },
    saveProfilePhoto(mentor, photo) {
      return withFileWrite(FILE, async () => {
        const all = readFile();
        const now = new Date().toISOString();
        const x = ((all.profiles ??= {})[mentor] ??= { data: null, photo: null, photo_at: null, updated_at: "" });
        Object.assign(x, { photo, photo_at: photo ? now : null, updated_at: now });
        await writeFile(all);
      });
    },
    async getCompany(email) {
      return readFile().companies?.[email] ?? null;
    },
    async listCompanies() {
      return Object.values(readFile().companies ?? {}).sort((a, b) => (b.updated_at ?? "").localeCompare(a.updated_at ?? ""));
    },
    recordVisit(visit) {
      return withFileWrite(FILE, async () => {
        const data = readFile();
        // 개발용 파일이 끝없이 커지지 않게 최근 5000줄만
        data.siteVisits = [...(data.siteVisits ?? []), { ...visit, created_at: new Date().toISOString() }].slice(-5000);
        await writeFile(data);
      });
    },
    recordSearch(words, found) {
      return withFileWrite(FILE, async () => {
        const data = readFile(), day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10), rows = data.searches ?? [];
        const kept = rows.find((s) => s.day === day && s.words === words);
        if (kept) Object.assign(kept, { found, times: kept.times + 1 });
        else rows.push({ day, words, found, times: 1 });
        data.searches = rows.slice(-5000);
        await writeFile(data);
      });
    },
    recordView(item, mark) {
      return withFileWrite(FILE, async () => {
        const data = readFile(), views = (data.views ??= {}), marks = (data.viewMarks ??= []);
        if (!marks.includes(mark)) {
          views[item] = (views[item] ?? 0) + 1;
          data.viewMarks = [...marks, mark].slice(-5000);
          await writeFile(data);
        }
        return views[item] ?? 0;
      });
    },
    async listViews() {
      return readFile().views ?? {};
    },
    async listSearches(since) {
      return (readFile().searches ?? []).filter((s) => s.day >= since);
    },
    async listVisits(since, max = 20000) {
      return (readFile().siteVisits ?? []).filter((v) => v.created_at >= since).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, max);
    },
    async listShowPosts() {
      return readShow().posts.sort((a, b) => b.created_at.localeCompare(a.created_at));
    },
    async getShowPost(id) {
      return readShow().posts.find(p => p.id === id) ?? null;
    },
    async saveShowPost(post) {
      const db = readShow();
      db.posts = [...db.posts.filter(p => p.id !== post.id), post];
      await writePrivateFile(SHOW_FILE, JSON.stringify(db));
    },
    async listShowResponses(post, owner) {
      return readShow().responses.filter(r => (!post || r.post === post) && (!owner || r.owner === owner));
    },
    async saveShowResponse(response) {
      const db = readShow();
      db.responses = [...db.responses.filter(r => !(r.post === response.post && r.owner === response.owner)), response];
      await writePrivateFile(SHOW_FILE, JSON.stringify(db));
    },
    async getSupportFeed() {
      const stored = readPrivateFile(FEED_FILE);
      return stored === null ? null : JSON.parse(stored);
    },
    async saveSupportFeed(feed) {
      await writePrivateFile(FEED_FILE, JSON.stringify({ ...feed, updated_at: new Date().toISOString() }));
    },
    async listPlazaKeys(owner) {
      return (readFile().siteOverrides ?? []).filter(x => x.kind === "company" && x.key.startsWith("plaza:"+owner+":")).map(x=>x.key);
    },
    async memberActivity(email) {
      const db = readFile();
      const mine = (row:{email:string}) => teamKey(row.email) === email;
      return {
        bookings: db.bookings.filter(mine),
        groups: (db.groupSignups ?? []).filter(mine),
        requests: (db.inquiries ?? []).filter(q => q.details?.event && mine(q)),
      };
    },
    async listSiteOverrides() {
      return (readFile().siteOverrides ?? []).filter((x) => !x.key.startsWith("plaza:") && !x.key.startsWith("survey:") && !x.key.startsWith("poster:"));
    },
    async listSurveys() {
      return (readFile().siteOverrides ?? []).filter((x) => x.kind === "event" && x.key.startsWith("survey:"));
    },
    saveSurveyResponse(event, visitor, answers) {
      return withFileWrite(FILE, async () => {
        const data = readFile();
        const now = new Date().toISOString();
        const all = data.surveyResponses ?? [];
        const before = all.find((r) => r.event === event && r.visitor === visitor);
        data.surveyResponses = [...all.filter((r) => r !== before), { event, visitor, answers, created_at: before?.created_at ?? now, updated_at: now }];
        await writeFile(data);
      });
    },
    async listSurveyResponses() {
      return (readFile().surveyResponses ?? [])
        .map(({ event, visitor, answers, updated_at }) => (isPaperId(visitor) ? { event, answers, updated_at, paper: { id: visitor, by: String(answers?.[PAPER_BY] ?? "") } } : { event, answers, updated_at }))
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
    },
    deletePaperSurveyResponse(event, id) {
      if (!isPaperId(id)) return Promise.reject(new Error("not a paper response"));
      return withFileWrite(FILE, async () => {
        const data = readFile();
        data.surveyResponses = (data.surveyResponses ?? []).filter((r) => !(r.event === event && r.visitor === id));
        await writeFile(data);
      });
    },
    async listMentorPasswords() {
      return readFile().mentorPasswords ?? [];
    },
    saveMentorPassword(mentor, hash) {
      return withFileWrite(FILE, async () => {
        const data = readFile();
        const rest = (data.mentorPasswords ?? []).filter((x) => x.mentor !== mentor);
        data.mentorPasswords = hash === null ? rest : [...rest, { mentor, hash, updated_at: new Date().toISOString() }];
        await writeFile(data);
      });
    },
    async getSiteOverride(kind, key) {
      return (readFile().siteOverrides ?? []).find((x) => x.kind === kind && x.key === key)?.data ?? null;
    },
    saveSiteOverride(kind, key, value) {
      return withFileWrite(FILE, async () => {
        const data = readFile();
        const rest = (data.siteOverrides ?? []).filter((x) => !(x.kind === kind && x.key === key));
        data.siteOverrides = value === null ? rest : [...rest, { kind, key, data: value, updated_at: new Date().toISOString() }];
        await writeFile(data);
      });
    },
    saveCompany(company) {
      return withFileWrite(FILE, async () => {
        const all = readFile();
        (all.companies ??= {})[company.email] = { ...company, updated_at: new Date().toISOString() };
        await writeFile(all);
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
        if (!entry || entry.details?.cancelled || entry.details?.released) throw new Error("처리할 수 없는 문의입니다.");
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
        // 1:1 나누기 칸은 나눈 시간마다 한 명, 그룹 칸은 정원까지. 같은 사람이 같은 칸을 두 번 잡지는 못한다
        const live = d.bookings.filter((b) => sameTime(b) && active(b.status));
        const split = slotSplit(slot.split ?? 1);
        if (split > 1) {
          if (!splitStarts(split).includes(input.minute ?? -1) || input.minutes !== 60 / split) throw new SlotChangedError("slot changed");
          if (live.some((b) => (b.minute ?? 0) === input.minute)) throw new SlotTakenError("slot taken");
        } else if (input.minute || (input.minutes && input.minutes !== 60)) {
          throw new SlotChangedError("slot changed");
        }
        if (live.length >= (split > 1 ? split : slotCapacity(slot.capacity ?? 1)) || live.some((b) => b.email.trim().toLowerCase() === input.email.trim().toLowerCase())) throw new SlotTakenError("slot taken");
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

/** 임시 저장소용: Supabase 트리거(mentor_group_signup_check, mentor_group_round_limit.sql)와 같은 확인 */
function checkGroupSeat(d: FileData, x: GroupSignup) {
  const project = (d.projects ?? []).find((p) => p.id === x.project);
  const group = project?.groups?.find((g) => g.id === x.group_id);
  if (!project || !group) throw new GroupSignupError("missing");
  const live = (d.groupSignups ?? []).filter((y) => y.project === x.project && y.status === "confirmed" && y.id !== x.id);
  const same = (y: GroupSignup) => y.email.trim().toLowerCase() === x.email.trim().toLowerCase();
  if (live.some((y) => y.group_id === x.group_id && same(y))) throw new GroupSignupError("dup");
  if (live.filter((y) => y.group_id === x.group_id).length >= group.capacity) throw new GroupSignupError("full");
  // 한도는 묶음마다: 팀(round 없음)은 group_pick개, 회차 시간대 그룹은 그 회차에서 하나 (mentor_group_round_limit.sql)
  const roundOf = (id: string) => project.groups?.find((g) => g.id === id)?.round ?? 0;
  const r = group.round ?? 0;
  if (live.filter((y) => same(y) && roundOf(y.group_id) === r).length >= (r ? 1 : project.group_pick ?? 1)) throw new GroupSignupError("limit");
}
