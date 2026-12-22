import { eventTickets, matchLog } from "@/lib/mentoring/event-tickets";
import type { MentoringInquiry } from "@/lib/mentoring/inquiries";
import { eventName, type MentorEvent } from "@/content/events";
import { allEvents, customKey, draftOf, isCustomEvent } from "@/lib/site/custom-events";
import { ORG_ACCOUNT_KEY, orgAccountKey } from "@/lib/site/org-programs";
import { findMentor, mentors } from "@/content/mentors";
import { mentorContacts } from "@/lib/mentoring/mentor-contacts";
import { mentorPasswordEnvName, mentorPasswordSources, siteAdminMentors, type MentorPasswordSource } from "@/lib/mentoring/auth";
import { teamKey, todayKST, type Booking, type GroupSignup, type Project } from "@/lib/mentoring/config";
import type { CompanyProfile } from "@/lib/mentoring/company";
import { ifMissing, type AnyStore } from "@/lib/mentoring/store";
import { APPLY_KEY, companyWroteLast, defaultSurveyMode, eventHidden, pausedMentorsOf, programMentoringsOf, programReportersOf, featuredUntilOf, mentorBlacklisted, mentorHidden, openCrew, settingsOf, siteSurveyPath, surveyKey, surveyModeOf, EMPTY_SETTINGS, type SiteOverride, type SiteSettings } from "@/lib/site/overrides";
import { summarizeResponses, surveyQuestions, type SurveyResponse } from "@/lib/site/survey-form";
import { kindOfKey, kstDate, lastSeen, pathCount, periodStart, summarize, userDaily, userVisits } from "@/lib/site/traffic";
import type { SiteVisit } from "@/lib/site/visits";
import { eventStatus, eventWhen } from "../events/format";
import type { ApplicationRow, CompaniesData, CompanyRow, EventPerson, EventsData, MentorsData, OrgPersonRow, OrgsData, OverviewData, Period, PersonLabel, TrafficData } from "./types";

/**
 * 사이트 관리 화면의 숫자를 모은다 (서버 전용). 모든 멘토의 기록을 한꺼번에 읽는다.
 * 표가 아직 없으면(site_admin.sql 실행 전) 트래픽은 비어 있고 'ready'가 false.
 */

/** 방문 기록을 읽는 최대 줄 수 (30일치). 넘으면 최근 것만 센다 */
export const VISIT_CAP = 20000;

export type SiteBase = {
  today: string;
  /** 최근 30일 방문 (표가 없으면 null) */
  visits: SiteVisit[] | null;
  settings: SiteSettings;
  settingsReady: boolean;
  projects: Project[];
  bookings: Booking[];
  companies: CompanyProfile[];
  groupSignups: GroupSignup[];
  /** 멘토마다 로그인 비밀번호가 어디에 있는지 (값은 없다) */
  passwords: Map<string, MentorPasswordSource>;
};

/** 30일 전 한국 자정 (ISO) */
const sinceIso = (today: string, days: number) => new Date(`${periodStart(today, days)}T00:00:00+09:00`).toISOString();

/**
 * 최근 30일 방문 기록은 1분 동안 다시 쓴다: 탭을 옮길 때마다 수천 줄을 새로 읽지 않게 (방문 숫자는 최대 1분 늦다).
 * 못 읽었으면(null) 기억하지 않는다
 */
const VISITS_TTL_MS = 60_000;
let visitCache: { since: string; at: number; rows: SiteVisit[] } | null = null;
let visitLoad: { since: string; promise: Promise<SiteVisit[] | null> } | null = null;
function recentVisits(store: AnyStore, since: string): Promise<SiteVisit[] | null> {
  const now = Date.now();
  if (visitCache && visitCache.since === since && now - visitCache.at < VISITS_TTL_MS) return Promise.resolve(visitCache.rows);
  if (visitLoad && visitLoad.since === since) return visitLoad.promise;
  const promise = store
    .listVisits(since, VISIT_CAP)
    .catch(ifMissing(null))
    .then((rows) => {
      if (rows) visitCache = { since, at: Date.now(), rows };
      return rows;
    })
    .finally(() => {
      if (visitLoad?.promise === promise) visitLoad = null;
    });
  visitLoad = { since, promise };
  return promise;
}

export async function loadBase(store: AnyStore, opts: { groups: boolean }): Promise<SiteBase> {
  const today = todayKST();
  const [visits, overrides, projects, bookings, companies, groupSignups, passwords] = await Promise.all([
    recentVisits(store, sinceIso(today, 30)),
    store.listSiteOverrides().catch(ifMissing(null)),
    store.listProjects(),
    store.listBookings(),
    store.listCompanies().catch(ifMissing([] as CompanyProfile[])),
    // 그룹 신청은 멘토마다 읽어야 한다 (기업 탭에서만)
    opts.groups ? Promise.all(mentors.map((m) => store.listGroupSignups(m.slug).catch(ifMissing([] as GroupSignup[])))).then((x) => x.flat()) : Promise.resolve([] as GroupSignup[]),
    mentorPasswordSources(mentors.map((m) => m.slug)),
  ]);
  return { today, visits, settings: overrides ? settingsOf(overrides) : EMPTY_SETTINGS, settingsReady: overrides !== null, projects, bookings, companies, groupSignups, passwords };
}

/** 방문 기록의 사람 key → 화면에 보일 이름 */
export function personLabel(key: string, companies: readonly CompanyProfile[]): PersonLabel {
  const kind = kindOfKey(key);
  if (kind === "mentor") {
    const slug = key.slice("mentor:".length);
    const m = findMentor(slug);
    return { key, kind, name: m ? `${m.name} 멘토` : slug, sub: siteAdminMentors().includes(slug) ? "멘토 · 사이트 관리자" : "멘토", href: `/mentoring/admin?mentor=${encodeURIComponent(slug)}` };
  }
  if (kind === "admin") return { key, kind, name: "관리자", sub: "관리자 비밀번호로 로그인" };
  if (kind === "company") {
    const email = key.slice("company:".length);
    const c = companies.find((x) => teamKey(x.email) === teamKey(email));
    return { key, kind, name: c?.company || c?.person || email, sub: email, href: `/mentoring/site?tab=companies&q=${encodeURIComponent(email)}` };
  }
  return { key, kind, name: `방문자 ${key.slice(2, 8)}`, sub: "로그인하지 않은 방문자" };
}

const confirmed = (b: Booking) => b.status === "confirmed";

export function overviewData(base: SiteBase): OverviewData {
  const { today, visits, settings, projects, bookings } = base;
  const v = visits ?? [];
  const month = summarize(v, today, 30, { pages: 6, referrers: 6, users: 400 });
  const week = summarize(v, today, 7, { pages: 0, referrers: 0, users: 0 });
  const month7 = today.slice(0, 7);
  const companies = companyRows(base);
  const people = month.users.filter((u) => u.kind !== "visitor").slice(0, 8);
  const pendingBy = new Map<string, number>();
  for (const b of bookings) if (b.status === "requested") pendingBy.set(b.mentor, (pendingBy.get(b.mentor) ?? 0) + 1);
  return {
    today,
    trafficReady: visits !== null,
    traffic: { today: month.today, week: week.total, month: month.total, daily: month.daily, pages: month.pages, referrers: month.referrers },
    mentors: {
      total: mentors.length,
      shown: mentors.filter((m) => !mentorHidden(m.slug, settings)).length,
      hidden: mentors.filter((m) => mentorHidden(m.slug, settings)).length,
      loginReady: mentors.filter((m) => base.passwords.get(m.slug)?.ready).length,
    },
    projects: {
      active: projects.filter((p) => p.status === "active").length,
      total: projects.length,
      participants: projects.filter((p) => p.status === "active").reduce((n, p) => n + (p.roster?.length ?? 0), 0),
    },
    bookings: {
      thisMonth: bookings.filter((b) => confirmed(b) && b.date.startsWith(month7)).length,
      pending: bookings.filter((b) => b.status === "requested").length,
      upcoming: bookings.filter((b) => confirmed(b) && b.date >= today).length,
      done: bookings.filter((b) => b.session_done).length,
    },
    companies: { total: companies.length, withProfile: companies.filter((c) => c.profileSaved).length },
    events: (() => {
      const events = allEvents(settings);
      const row = (e: MentorEvent) => {
        const s = eventStatus(e, today);
        return { slug: e.slug, name: eventName(e), date: e.date, status: s.label, kind: s.kind, hidden: eventHidden(e.slug, settings) };
      };
      // 다가오는 행사(가까운 날부터)를 먼저, 그다음 지난 행사(최근부터) 4개까지
      const ahead = events.filter((e) => e.date >= today).sort((a, b) => a.date.localeCompare(b.date));
      const past = events.filter((e) => e.date < today).sort((a, b) => b.date.localeCompare(a.date));
      const next = ahead.find((e) => !eventHidden(e.slug, settings));
      return {
        total: events.length,
        upcoming: ahead.filter((e) => !eventHidden(e.slug, settings)).length,
        next: next ? row(next) : null,
        list: [...ahead, ...past].slice(0, 4).map(row),
      };
    })(),
    recentPeople: people.map((u) => ({ person: personLabel(u.key, base.companies), last: u.last, views: u.views })),
    attention: [...pendingBy.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([slug, pending]) => ({ slug, name: findMentor(slug)?.name ?? slug, pending, href: `/mentoring/admin?mentor=${encodeURIComponent(slug)}` })),
  };
}

export function trafficData(base: SiteBase, period: Period, user: string | null): TrafficData {
  const v = base.visits ?? [];
  const key = user && user.length <= 200 ? user : null;
  // 고른 사람은 목록을 줄여도 꼭 넣는다 (그래야 그 사람 숫자가 맞게 보인다)
  const summary = summarize(v, base.today, period, { pages: 30, referrers: 15, users: 300, keep: key });
  const people: Record<string, PersonLabel> = {};
  for (const u of summary.users) people[u.key] = personLabel(u.key, base.companies);
  const rows = key ? userVisits(v, key) : [];
  return {
    period,
    today: base.today,
    trafficReady: base.visits !== null,
    summary,
    people,
    // 멘토·기업·관리자는 방문이 없어도 '아직 방문 기록이 없습니다'를 보여 준다
    selected:
      key && (rows.length || kindOfKey(key) !== "visitor")
        ? {
            person: personLabel(key, base.companies),
            visits: rows.map((x) => ({ at: x.created_at, path: x.path, referrer: x.referrer, device: x.device, country: x.country })),
            daily: rows.length ? userDaily(v, key) : {},
          }
        : null,
    bookingsInPeriod: base.bookings.filter((b) => {
      const d = b.created_at ? kstDate(b.created_at) : "";
      return d >= summary.from && d <= summary.to;
    }).length,
    capped: v.length >= VISIT_CAP,
  };
}

export function mentorsData(base: SiteBase, profiles: { mentor: string; data: unknown }[] | null): MentorsData {
  const { today, visits, settings, projects, bookings } = base;
  const seen = lastSeen(visits ?? []);
  const admins = siteAdminMentors();
  const contacts = mentorContacts(projects);
  return {
    settingsReady: base.settingsReady,
    trafficReady: visits !== null,
    rows: mentors.map((m) => {
      const mine = bookings.filter((b) => b.mentor === m.slug);
      const projs = projects.filter((p) => p.mentor === m.slug);
      return {
        slug: m.slug,
        name: m.name,
        title: m.title,
        photo: m.photo,
        hidden: mentorHidden(m.slug, settings),
        blacklist: mentorBlacklisted(m.slug, settings),
        siteAdmin: admins.includes(m.slug),
        contact: contacts.get(m.slug) ?? { email: "", phone: "" },
        loginReady: Boolean(base.passwords.get(m.slug)?.ready),
        password: { source: base.passwords.get(m.slug)?.source ?? null, updatedAt: base.passwords.get(m.slug)?.updatedAt ?? null, envName: mentorPasswordEnvName(m.slug) },
        profileEdited: Boolean(profiles?.some((x) => x.mentor === m.slug && x.data)),
        projects: { active: projs.filter((p) => p.status === "active").length, total: projs.length },
        bookings: {
          pending: mine.filter((b) => b.status === "requested").length,
          confirmed: mine.filter(confirmed).length,
          upcoming: mine.filter((b) => confirmed(b) && b.date >= today).length,
          done: mine.filter((b) => b.session_done).length,
        },
        events: allEvents(settings).filter((e) => e.speakers.includes(m.slug) || e.mentors.includes(m.slug)).length,
        lastSeen: seen.get(`mentor:${m.slug}`) ?? null,
        profileViews: pathCount(visits ?? [], `/mentoring/mentors/${m.slug}`),
      };
    }),
  };
}

export function eventsData(base: SiteBase, surveys: readonly SiteOverride[] = [], responses: readonly SurveyResponse[] | null = null, requests: ReadonlyMap<string, MentoringInquiry[] | null> = new Map()): EventsData {
  const { today, visits, settings } = base;
  // 기록에 남은 사람: 관리자 비밀번호로 들어온 사람 또는 사이트 관리자 멘토
  const whoName = (by: string) => (by === "admin" ? "관리자" : (findMentor(by)?.name ?? "알 수 없음"));
  const person = (slug: string): EventPerson | null => {
    const m = findMentor(slug);
    return m ? { slug, name: m.name, photo: m.photo } : null;
  };
  return {
    today,
    settingsReady: base.settingsReady,
    trafficReady: visits !== null,
    mentorOptions: mentors.map((m) => ({ slug: m.slug, name: m.name })),
    mentoringOptions: [...base.projects]
      .sort((a, b) => Number(b.status === "active") - Number(a.status === "active") || b.created_at.localeCompare(a.created_at))
      .map((p) => ({ id: p.id, name: p.name, mentorName: findMentor(p.mentor)?.name ?? p.mentor, active: p.status === "active" })),
    rows: allEvents(settings)
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((e) => {
        const until = featuredUntilOf(e, settings);
        const hidden = eventHidden(e.slug, settings);
        return {
          slug: e.slug,
          name: eventName(e),
          subtitle: e.subtitle,
          date: e.date,
          start: e.start,
          end: e.end,
          when: eventWhen(e),
          poster: e.poster,
          custom: isCustomEvent(e.slug, settings) ? draftOf(e) : null,
          venue: [e.venue?.name, e.venue?.room].filter(Boolean).join(" "),
          status: eventStatus(e, today),
          hidden,
          featuredUntil: until,
          featuredDefault: e.featuredUntil,
          featuredNow: !hidden && today <= until,
          speakers: e.speakers.map(person).filter((x): x is EventPerson => Boolean(x)),
          mentors: e.mentors.map(person).filter((x): x is EventPerson => Boolean(x)).map((p) => ({ ...p, paused: pausedMentorsOf(e.slug, settings).includes(p.slug) })),
          sessions: e.sessions.length,
          mentorings: programMentoringsOf(e.slug, settings),
          org: (() => {
            const rec = settings.events.get(customKey(e.slug))?.custom;
            if (!rec?.owner) return null;
            const rv = rec.review;
            return {
              name: rec.owner.name,
              org: rec.owner.org,
              email: rec.owner.email,
              trusted: Boolean(settings.companies.get(orgAccountKey(rec.owner.email))?.org_account?.trusted),
              review: rv ? { status: rv.status, at: rv.at, by: rv.by === "trusted" ? "신뢰 기관 자동 게시" : rv.by ? whoName(rv.by) : "", note: rv.note ?? "", editedAt: rv.edited_at ?? "" } : null,
              invites: (rec.invites ?? []).map((x) => ({ mentor: x.mentor, name: findMentor(x.mentor)?.name ?? x.mentor, role: x.role, status: x.status })),
            };
          })(),
          reporters: programReportersOf(e.slug, settings).map((r) => ({ name: r.name, email: r.email, org: r.org ?? "", title: r.title ?? "", at: r.at })),
          views: pathCount(visits ?? [], `/events/${e.slug}`),
          survey: surveys.find((s) => s.key === surveyKey(e.slug))?.data?.survey ?? null,
          surveyMode: surveyModeOf(e, settings),
          surveyModeDefault: defaultSurveyMode(e),
          surveyLink: e.wrapUp?.survey && e.wrapUp.surveyQr ? e.wrapUp.survey : null,
          surveyPath: siteSurveyPath(e.slug),
          live: responses ? summarizeResponses(surveyQuestions(e), responses.filter((r) => r.event === e.slug)) : null,
          attendance: (() => {
            const a = surveys.find((s) => s.key === surveyKey(e.slug))?.data?.attendance;
            if (!a) return null;
            const entry = (x: { count: number | null; by: string; at: string }) => ({ count: x.count, by: whoName(x.by), at: x.at });
            return { ...entry(a), history: (a.history ?? []).map(entry) };
          })(),
          paper: responses ? responses.filter((r) => r.event === e.slug && r.paper).map((r) => ({ id: r.paper!.id, by: whoName(r.paper!.by), at: r.updated_at })) : null,
          questions: surveyQuestions(e),
          requests: e.tickets
            ? {
                total: e.tickets.total,
                until: e.tickets.until,
                crew: openCrew(e, settings).map(person).filter((x): x is EventPerson => Boolean(x)).map(({ slug, name }) => ({ slug, name })),
                list:
                  requests.get(e.slug) ? eventTickets(requests.get(e.slug)!, e.tickets.total).list.map(({ q, ticket, waitlist, position, version }) => ({
                    id: q.id, ticket, waitlist, position, version,
                    released: q.details?.released ?? null,
                    history: (q.details?.history ?? []).map(h => ({ ...h, by: findMentor(h.by)?.name ?? h.by, mentor: findMentor(h.mentor)?.name ?? h.mentor })),
                    name: q.name,
                    organization: q.organization,
                    email: q.email,
                    phone: q.phone,
                    message: q.message,
                    mentor: q.mentor,
                    mentorName: findMentor(q.mentor)?.name ?? q.mentor,
                    outOfCrew: !e.mentors.includes(q.mentor),
                    eventName: q.details?.eventName ?? `${eventName(e)} ${e.subtitle}`.trim(),
                    status: q.status,
                    created_at: q.created_at,
                    cancelled: q.details?.cancelled
                      ? { at: q.details.cancelled.at, reason: q.details.cancelled.reason, mailed: q.details.cancelled.mailed, quiet: Boolean(q.details.cancelled.quiet), mentorName: findMentor(q.details.cancelled.mentor)?.name ?? q.details.cancelled.mentor }
                      : null,
                    movedFrom: q.details?.moved ? (findMentor(q.details.moved.from)?.name ?? q.details.moved.from) : null,
                    matched: Boolean(matchLog(q)),
                  })) : null,
              }
            : null,
        };
      }),
  };
}

/** 기업 = 이메일 하나. 명단·예약·그룹 신청·기업이 직접 적은 정보를 모든 멘토에 걸쳐 합친다 */
export function companyRows(base: SiteBase): CompanyRow[] {
  const { today, projects, bookings, companies, groupSignups, visits, settings } = base;
  const seen = lastSeen(visits ?? []);
  const rows = new Map<string, CompanyRow>();
  const row = (email: string) => {
    const key = teamKey(email);
    let r = rows.get(key);
    if (!r) {
      r = { email: key, company: "", person: "", title: "", phone: "", item: "", target: "", website: "", intro: "", profileSaved: false, updatedAt: "", adminEditedAt: null, mentors: [], projects: [], bookings: { confirmed: 0, pending: 0, upcoming: 0, done: 0 }, groups: 0, lastActivity: "", lastSeen: null };
      rows.set(key, r);
    }
    return r;
  };
  const fill = (r: CompanyRow, x: { company?: string; person?: string; phone?: string; item?: string }) => {
    if (!r.company && x.company) r.company = x.company;
    if (!r.person && x.person) r.person = x.person;
    if (!r.phone && x.phone) r.phone = x.phone;
    if (!r.item && x.item) r.item = x.item;
  };
  const touch = (r: CompanyRow, at: string | null | undefined) => {
    if (at && at > r.lastActivity) r.lastActivity = at;
  };
  const addMentor = (r: CompanyRow, slug: string) => {
    if (!r.mentors.some((m) => m.slug === slug)) r.mentors.push({ slug, name: findMentor(slug)?.name ?? slug });
  };
  // 기업이 직접 적은 정보가 가장 정확하므로 먼저
  for (const c of companies) {
    if (!c.email?.includes("@")) continue;
    const r = row(c.email);
    Object.assign(r, { company: c.company, person: c.person, title: c.title, phone: c.phone, item: c.item, target: c.target, website: c.website, intro: c.intro });
    // 관리자가 마지막으로 고쳤으면, 기업이 직접 저장한 때만 '정보 작성'·활동으로 센다
    const mark = settings.companies.get(teamKey(c.email));
    if (companyWroteLast(c.updated_at, mark)) {
      Object.assign(r, { profileSaved: true, updatedAt: c.updated_at });
      touch(r, c.updated_at);
    } else {
      Object.assign(r, { profileSaved: Boolean(mark?.company_at), updatedAt: mark?.company_at ?? "", adminEditedAt: mark?.admin_at ?? null });
      touch(r, mark?.company_at);
    }
  }
  for (const p of projects) {
    for (const e of p.roster ?? []) {
      if (!e.email?.includes("@")) continue;
      const r = row(e.email);
      fill(r, { company: e.company, person: e.name, phone: e.phone, item: e.item });
      if (!r.projects.some((x) => x.id === p.id)) r.projects.push({ id: p.id, name: p.name, mentor: p.mentor });
      addMentor(r, p.mentor);
      touch(r, e.joined_at ?? p.created_at);
    }
  }
  for (const b of bookings) {
    if (!b.email?.includes("@") || (b.status !== "requested" && b.status !== "confirmed")) continue;
    const r = row(b.email);
    fill(r, { company: b.org, person: b.name, phone: b.phone });
    addMentor(r, b.mentor);
    if (b.project && !r.projects.some((x) => x.id === b.project)) {
      const p = projects.find((x) => x.id === b.project);
      if (p) r.projects.push({ id: p.id, name: p.name, mentor: p.mentor });
    }
    if (b.status === "requested") r.bookings.pending++;
    else {
      r.bookings.confirmed++;
      if (b.date >= today) r.bookings.upcoming++;
    }
    if (b.session_done) r.bookings.done++;
    touch(r, b.created_at);
  }
  for (const g of groupSignups) {
    if (g.status !== "confirmed" || !g.email?.includes("@")) continue;
    const r = row(g.email);
    fill(r, { company: g.company, person: g.name, phone: g.phone, item: g.item });
    addMentor(r, g.mentor);
    const p = projects.find((x) => x.id === g.project);
    if (p && !r.projects.some((x) => x.id === p.id)) r.projects.push({ id: p.id, name: p.name, mentor: p.mentor });
    r.groups++;
    touch(r, g.created_at);
  }
  for (const r of rows.values()) r.lastSeen = seen.get(`company:${r.email}`) ?? null;
  return [...rows.values()].sort((a, b) => b.lastActivity.localeCompare(a.lastActivity) || a.email.localeCompare(b.email));
}

export function companiesData(base: SiteBase): CompaniesData {
  return { rows: companyRows(base), trafficReady: base.visits !== null };
}

/** 기관 탭: 멘토 · 기관 가입 신청과 기관 담당자 (프로그램 보고 초대 + 멘토링 담당자) */
export function orgsData(base: SiteBase): OrgsData {
  const { settings, projects, today } = base;
  const events = allEvents(settings);
  const titleOf = (e: MentorEvent) => `${eventName(e)} ${e.subtitle ?? ""}`.trim();
  const nameOfEvent = new Map(events.map((e) => [e.slug, titleOf(e)]));
  const applications: ApplicationRow[] = [];
  for (const [key, data] of settings.companies) {
    const a = key.startsWith(APPLY_KEY) ? data.application : undefined;
    if (!a) continue;
    applications.push({ kind: a.kind, name: a.name, email: a.email, phone: a.phone, org: a.org, title: a.title, note: a.note, at: a.at, done: a.done ? { at: a.done.at, how: a.done.how, program: a.done.program ? (nameOfEvent.get(a.done.program) ?? a.done.program) : "" } : null });
  }
  applications.sort((a, b) => Number(Boolean(a.done)) - Number(Boolean(b.done)) || b.at.localeCompare(a.at));
  const people = new Map<string, OrgPersonRow>();
  const person = (email: string, info: { name: string; org?: string; title?: string }) => {
    const key = teamKey(email);
    const row = people.get(key) ?? { email: key, name: info.name, org: info.org ?? "", title: info.title ?? "", programs: [], mentorings: [], account: null, opened: 0 };
    people.set(key, row);
    return row;
  };
  for (const [key, data] of settings.companies) {
    const a = key.startsWith(ORG_ACCOUNT_KEY) ? data.org_account : undefined;
    if (a) person(key.slice(ORG_ACCOUNT_KEY.length), a).account = { trusted: a.trusted, at: a.at };
  }
  for (const e of events) {
    for (const r of programReportersOf(e.slug, settings)) person(r.email, r).programs.push({ slug: e.slug, name: titleOf(e) });
    const owner = settings.events.get(customKey(e.slug))?.custom?.owner;
    if (owner) person(owner.email, owner).opened++;
  }
  for (const p of projects) {
    for (const m of p.managers ?? []) {
      if (!m.key) continue;
      person(m.email, m).mentorings.push({ id: p.id, name: p.name, mentorName: findMentor(p.mentor)?.name ?? p.mentor, via: m.program ? (nameOfEvent.get(m.program) ?? "") : "" });
    }
  }
  return {
    settingsReady: base.settingsReady,
    applications,
    people: [...people.values()].sort((a, b) => a.name.localeCompare(b.name, "ko")),
    programOptions: events.sort((a, b) => b.date.localeCompare(a.date)).map((e) => ({ slug: e.slug, name: titleOf(e), done: eventStatus(e, today).kind === "done" })),
  };
}
