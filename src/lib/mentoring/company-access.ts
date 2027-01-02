import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { findMentor, mentors } from "@/content/mentors";
import { hasOneOnOne, oneOnOneRoundNos, teamKey, type Booking, type MeetingMode, type Project } from "./config";
import { emptyCompany, type CompanyProfile } from "./company";
import { listParticipantMaterials, listSessionLogs } from "./participant-storage";
import type { ParticipantMaterial, SessionLog } from "./participants";
import { getStore, ifMissing, missingTable } from "./store";

/**
 * 기업 화면 로그인: 이메일로 받은 링크(24시간)를 열면 서명한 쿠키(30일)로 들어와 있다.
 * 비밀번호는 없다. 멘토링 명단·예약·그룹 신청·고객 목록에 있는 이메일만 링크를 받는다.
 */

const DAY = 24 * 60 * 60;
const COOKIE = "om_company";
const SESSION_DAYS = 30;
const local = globalThis as typeof globalThis & { onairCompanyKey?: Buffer };

function sign(kind: "link" | "session", email: string, expiry: string) {
  const key = process.env.MENTOR_LOGIN_SECRET || process.env.ADMIN_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  return createHmac("sha256", key || (local.onairCompanyKey ??= randomBytes(32))).update(JSON.stringify(["company", kind, email, expiry])).digest("base64url");
}
const sameSig = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const now = () => Math.floor(Date.now() / 1000);

/** {만료}.{이메일 base64url}.{서명} 을 만들고 읽는다 */
function pack(kind: "link" | "session", email: string, seconds: number) {
  const e = teamKey(email);
  const expiry = String(now() + seconds);
  return `${expiry}.${Buffer.from(e).toString("base64url")}.${sign(kind, e, expiry)}`;
}
function unpack(kind: "link" | "session", token: string | undefined) {
  const m = /^(\d{10})\.([A-Za-z0-9_-]{4,200})\.([A-Za-z0-9_-]{43})$/.exec(token ?? "");
  if (!m || Number(m[1]) <= now()) return null;
  const email = Buffer.from(m[2], "base64url").toString("utf8");
  if (!email.includes("@") || email.length > 120) return null;
  return sameSig(sign(kind, email, m[1]), m[3]) ? email : null;
}

/** 메일로 보낼 로그인 주소 (사이트 주소 없이) */
export const companyLinkPath = (email: string) => `/mentoring/company/login/${pack("link", email, DAY)}`;
/** 링크가 맞으면 이메일 */
export const companyLinkEmail = (token: string) => unpack("link", token);

export async function setCompanySession(email: string) {
  (await cookies()).set(COOKIE, pack("session", email, SESSION_DAYS * DAY), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/mentoring",
    maxAge: SESSION_DAYS * DAY,
  });
}
export async function clearCompanySession() {
  (await cookies()).set(COOKIE, "", { path: "/mentoring", maxAge: 0 });
}
/** 로그인한 기업의 이메일 (없으면 null) */
export async function companySession() {
  return unpack("session", (await cookies()).get(COOKIE)?.value);
}

type Store = NonNullable<ReturnType<typeof getStore>>;

/** 이 이메일이 멘토링에 참여한 기업인지. 맞으면 처음 기업 정보로 쓸 값 */
export async function knownCompany(store: Store, rawEmail: string): Promise<CompanyProfile | null> {
  const email = teamKey(rawEmail);
  const base = emptyCompany(email);
  for (const p of await store.listProjects()) {
    const r = (p.roster ?? []).find((x) => teamKey(x.email) === email);
    if (r) return { ...base, person: r.name, company: r.company ?? "", item: r.item ?? "", phone: r.phone ?? "" };
  }
  const b = (await store.listBookings()).find((x) => (x.status === "confirmed" || x.status === "requested") && teamKey(x.email) === email);
  if (b) return { ...base, person: b.name, company: b.org, phone: b.phone };
  for (const m of mentors) {
    const g = (await store.listGroupSignups(m.slug).catch(ifMissing([]))).find((x) => x.status === "confirmed" && teamKey(x.email) === email);
    if (g) return { ...base, person: g.name, company: g.company, item: g.item, phone: g.phone };
    const c = (await store.listContacts(m.slug).catch(ifMissing([]))).find((x) => x.kind !== "org" && teamKey(x.email) === email);
    if (c) return { ...base, person: c.person, company: c.org, title: c.title, item: c.item, phone: c.phone };
  }
  return null;
}

/** 저장한 기업 정보, 없으면 멘토링 기록에서 채운 값 */
export async function companyProfile(store: Store, email: string) {
  const saved = await store.getCompany(email).catch((e) => {
    if (missingTable(e)) return null;
    throw e;
  });
  return saved ?? (await knownCompany(store, email)) ?? emptyCompany(email);
}

export type CompanyRound = {
  no: number | null;
  title: string;
  /** 회차 계획의 방식 (예약 전에도 보인다) */
  planMode: MeetingMode | null;
  period: string;
  booking: { date: string; hour: number; minute?: number | null; minutes?: number | null; status: Booking["status"]; mode: MeetingMode | null; place: string; link: string; token: string; done: boolean } | null;
};
export type CompanyGroup = { /** 몇 회차의 그룹인지. 회차가 없으면 null */ round: number | null; /** 회차를 뺀 그룹 이름 */ title: string; name: string; date: string; start: string; end: string; mode: MeetingMode | null; place: string; note: string };
export type CompanyProject = {
  id: string;
  name: string;
  status: Project["status"];
  mentor: { slug: string; name: string; photo: string };
  /** 일정을 고르는 멘토링 시트 주소 (비밀번호는 안내 메일에 있다) */
  sheet: string;
  rounds: CompanyRound[];
  groups: CompanyGroup[];
  files: ParticipantMaterial[];
  /** 멘토가 공유한 멘토링 일지 */
  logs: SessionLog[];
  /** 회차 번호 → 회차 제목 */
  titles: Record<number, string>;
};

const shortDate = (d?: string) => (d ? `${Number(d.slice(5, 7))}. ${Number(d.slice(8, 10))}.` : "");
const period = (from?: string, until?: string) => (from || until ? `${shortDate(from)} ~ ${shortDate(until)}` : "");
const roundOf = (b: Booking): CompanyRound["booking"] => ({
  date: b.date,
  hour: b.hour,
  minute: b.minute,
  minutes: b.minutes,
  status: b.status,
  mode: b.meeting_mode,
  place: b.meeting_place,
  // 접속 링크는 확정된 다음에만
  link: b.status === "confirmed" ? b.meeting_link : "",
  token: b.token,
  done: b.session_done,
});

/** 기업 화면에 보일 내 멘토링: 참여한 멘토링마다 회차·그룹·공유 자료·멘토링 일지. 멘토만 보는 멘토 메모나 다른 참가자 정보는 넣지 않는다 */
export async function companyOverview(store: Store, rawEmail: string): Promise<{ projects: CompanyProject[]; single: (CompanyRound & { mentor: { slug: string; name: string } })[] }> {
  const email = teamKey(rawEmail);
  const [projects, bookings] = await Promise.all([store.listProjects(), store.listBookings()]);
  const mine = bookings.filter((b) => teamKey(b.email) === email && (b.status === "requested" || b.status === "confirmed"));
  const signups = (await Promise.all(mentors.map((m) => store.listGroupSignups(m.slug).catch(ifMissing([]))))).flat().filter((g) => g.status === "confirmed" && teamKey(g.email) === email);

  const out: CompanyProject[] = [];
  for (const p of projects) {
    const inRoster = (p.roster ?? []).some((r) => teamKey(r.email) === email);
    const pb = mine.filter((b) => b.project === p.id);
    const pg = signups.filter((g) => g.project === p.id);
    if (!inRoster && !pb.length && !pg.length) continue;
    const m = findMentor(p.mentor);
    const plan = p.plan ?? [];
    const numbered = Array.from({ length: Math.max(p.sessions, ...pb.map((b) => b.session_no ?? 0)) }, (_, i) => i + 1);
    // 그룹 회차는 아래 그룹 목록에 나온다 (1:1 회차 칸에서 뺀다)
    const oneOnOne = new Set(oneOnOneRoundNos(p));
    const rounds: CompanyRound[] = !hasOneOnOne(p)
      ? []
      : numbered.filter((no) => oneOnOne.has(no) || pb.some((b) => b.session_no === no)).map((no) => {
          const s = plan.find((x) => x.no === no);
          const b = pb.find((x) => x.session_no === no);
          return { no, title: s?.title ?? "", planMode: s?.mode ?? null, period: period(s?.from, s?.until), booking: b ? roundOf(b) : null };
        });
    for (const b of pb.filter((x) => !x.session_no)) rounds.push({ no: null, title: "", planMode: null, period: "", booking: roundOf(b) });
    const groups = pg
      .map((g) => (p.groups ?? []).find((x) => x.id === g.group_id))
      .filter((g): g is NonNullable<typeof g> => Boolean(g))
      .map((g) => ({ round: g.round ?? null, title: g.name, name: g.round ? `${g.round}회차 · ${g.name}` : g.name, date: g.date ?? "", start: g.start ?? "", end: g.end ?? "", mode: g.mode ?? null, place: g.place ?? "", note: g.note ?? "" }));
    const [files, logs] = await Promise.all([
      listParticipantMaterials(p.id, email, true).catch(() => []),
      listSessionLogs(p.id, email).catch((error) => { console.error("[session logs]", error); return []; }),
    ]);
    out.push({
      id: p.id,
      name: p.name,
      status: p.status,
      mentor: { slug: p.mentor, name: m?.name ?? "", photo: m?.photo ?? "" },
      sheet: `/mentoring/mentors/${p.mentor}?sheet=p-${p.id}`,
      rounds,
      groups,
      files,
      logs,
      titles: Object.fromEntries(plan.map((x) => [x.no, x.title ?? ""])),
    });
  }
  // 진행 중인 멘토링을 먼저
  out.sort((a, b) => Number(a.status === "completed") - Number(b.status === "completed"));
  const single = mine.filter((b) => !b.project).map((b) => ({ no: null, title: "", planMode: null, period: "", booking: roundOf(b), mentor: { slug: b.mentor, name: findMentor(b.mentor)?.name ?? "" } }));
  return { projects: out, single };
}
