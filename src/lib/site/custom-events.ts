import { backdropOf, EVENT_BACKDROPS, events, type EventBackdrop, type EventSession, type MentorEvent } from "@/content/events";
import { findMentor } from "@/content/mentors";
import { eventHidden, featuredUntilOf, isDate, type SiteSettings } from "./overrides";
import type { MentorInvite, ProgramOwner, ProgramReview } from "./org-programs";

/**
 * 사이트 관리에서 만든 행사. 코드에 적힌 행사(content/events.ts)와 같은 모양으로 쓰고,
 * 사이트 설정 표(site_overrides)의 행사 칸에 'custom:<slug>' 열쇠로 저장한다.
 * 공개 · 안내 기간 · 설문 설정은 코드 행사와 같은 열쇠(slug, survey:slug)를 그대로 쓴다.
 */
export const CUSTOM_KEY = "custom:";
export const customKey = (slug: string) => `${CUSTOM_KEY}${slug}`;

export type CustomEventRecord = {
  event: MentorEvent;
  /** 만든 사람 (admin 또는 멘토 slug) · 만든 때 · 마지막으로 고친 사람과 때 */
  created_by: string;
  created_at: string;
  updated_by: string;
  updated_at: string;
  /** 기관이 직접 연 프로그램이면 그 기관 · 검토 상태 · 멘토 초대 */
  owner?: ProgramOwner;
  review?: ProgramReview;
  invites?: MentorInvite[];
};

/** 편집 화면과 주고받는 행사 내용 (빈 칸은 빈 글자) */
export type EventDraft = {
  slug: string;
  titleLead: string;
  title: string;
  subtitle: string;
  tagline: string;
  date: string;
  /** 여러 날 행사의 마지막 날 (하루 행사면 빈칸) */
  until: string;
  start: string;
  end: string;
  /** 비대면 온라인 행사 */
  online: boolean;
  /** 행사 페이지 배경 */
  backdrop: EventBackdrop;
  /** 첫 화면에 크게 강조하는 안내 */
  highlight: string;
  /** 멘토 요청 티켓 수 (0이면 요청을 받지 않는다) · 요청 마감일 */
  tickets: number;
  ticketsUntil: string;
  /** 주최 (한 줄에 하나) */
  hosts: string[];
  program: { icon: string; label: string }[];
  speakers: string[];
  mentors: string[];
  mentorsNote: string;
  sessions: { start: string; end: string; title: string; detail: string; speaker: string }[];
  venue: { name: string; room: string; address: string; transit: string; checkin: string; parking: string; map: string };
  /** 사업계획서 등 제출을 받을 메일 (없으면 설문만) */
  submitEmail: string;
};

export const EVENT_LIMITS = {
  slug: 40,
  titleLead: 30,
  title: 60,
  subtitle: 60,
  tagline: 140,
  highlight: 200,
  tickets: 500,
  host: 40,
  hosts: 5,
  programs: 8,
  programIcon: 4,
  programLabel: 20,
  people: 20,
  mentorsNote: 120,
  sessions: 24,
  sessionTitle: 80,
  sessionDetail: 300,
  venueName: 80,
  venueRoom: 60,
  venueAddress: 120,
  venueTransit: 300,
  venueCheckin: 200,
  venueParking: 200,
  venueMap: 500,
  email: 120,
} as const;

export const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const emptyDraft = (date: string): EventDraft => ({
  slug: "",
  titleLead: "",
  title: "",
  subtitle: "",
  tagline: "",
  date,
  until: "",
  start: "14:00",
  end: "17:00",
  online: false,
  backdrop: "space",
  highlight: "",
  tickets: 0,
  ticketsUntil: "",
  hosts: ["온에어플래닛"],
  program: [],
  speakers: [],
  mentors: [],
  mentorsNote: "",
  sessions: [],
  venue: { name: "", room: "", address: "", transit: "", checkin: "", parking: "", map: "" },
  submitEmail: "",
});

/** 저장된 행사를 편집 화면 칸으로 */
export function draftOf(e: MentorEvent): EventDraft {
  return {
    slug: e.slug,
    titleLead: e.titleLead ?? "",
    title: e.title,
    subtitle: e.subtitle,
    tagline: e.tagline,
    date: e.date,
    until: e.until ?? "",
    start: e.start,
    end: e.end,
    online: Boolean(e.online),
    backdrop: backdropOf(e),
    highlight: e.highlight ?? "",
    tickets: e.tickets?.total ?? 0,
    ticketsUntil: e.tickets?.until ?? "",
    hosts: [...e.hosts],
    program: e.program.map((p) => ({ ...p })),
    speakers: [...e.speakers],
    mentors: [...e.mentors],
    mentorsNote: e.mentorsNote ?? "",
    sessions: e.sessions.map((s) => ({ start: s.start, end: s.end, title: s.title, detail: s.detail ?? "", speaker: s.speaker ?? "" })),
    venue: {
      name: e.venue?.name ?? "",
      room: e.venue?.room ?? "",
      address: e.venue?.address ?? "",
      transit: e.venue?.transit ?? "",
      checkin: e.venue?.checkin ?? "",
      parking: e.venue?.parking ?? "",
      map: e.venue?.map ?? "",
    },
    submitEmail: e.wrapUp?.email ?? "",
  };
}

const text = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const para = (v: unknown, max: number) => String(v ?? "").replace(/\r\n/g, "\n").trim().slice(0, max);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
const people = (v: unknown) => [...new Set(list(v).map((s) => text(s, 60)).filter((s) => findMentor(s)))].slice(0, EVENT_LIMITS.people);
const httpsUrl = (v: unknown) => {
  const s = text(v, EVENT_LIMITS.venueMap);
  if (!s) return "";
  try {
    const u = new URL(s);
    return u.protocol === "https:" ? u.toString() : "";
  } catch {
    return "";
  }
};

/** 편집 화면에서 받은 내용을 걸러 행사로 만든다. 틀린 곳이 있으면 그 까닭 */
export function eventFromDraft(raw: unknown, slug: string): { event: MentorEvent } | { error: string } {
  const d = obj(raw);
  const title = text(d.title, EVENT_LIMITS.title);
  if (!title) return { error: "행사 이름을 적어 주세요." };
  const date = text(d.date, 10);
  if (!isDate(date)) return { error: "행사 날짜를 골라 주세요." };
  const start = text(d.start, 5);
  const end = text(d.end, 5);
  if (!TIME.test(start) || !TIME.test(end)) return { error: "시작 · 끝 시간을 골라 주세요." };
  if (end <= start) return { error: "끝 시간은 시작 시간보다 늦어야 합니다." };
  const until = text(d.until, 10);
  if (until && (!isDate(until) || until < date)) return { error: "마지막 날은 첫날과 같거나 늦어야 합니다." };
  const last = until > date ? until : date;

  const hosts = list(d.hosts).map((h) => text(h, EVENT_LIMITS.host)).filter(Boolean).slice(0, EVENT_LIMITS.hosts);
  const program = list(d.program)
    .map((p) => ({ icon: text(obj(p).icon, EVENT_LIMITS.programIcon) || "✦", label: text(obj(p).label, EVENT_LIMITS.programLabel) }))
    .filter((p) => p.label)
    .slice(0, EVENT_LIMITS.programs);

  const sessions: EventSession[] = [];
  for (const [i, s] of list(d.sessions).slice(0, EVENT_LIMITS.sessions).entries()) {
    const o = obj(s);
    const st = text(o.title, EVENT_LIMITS.sessionTitle);
    const ss = text(o.start, 5);
    const se = text(o.end, 5);
    if (!st && !ss && !se) continue;
    if (!st) return { error: `시간표 ${i + 1}번째 줄의 제목을 적어 주세요.` };
    if (!TIME.test(ss) || !TIME.test(se) || se <= ss) return { error: `시간표 '${st}'의 시작 · 끝 시간을 확인해 주세요.` };
    const speaker = text(o.speaker, 60);
    const detail = para(o.detail, EVENT_LIMITS.sessionDetail);
    sessions.push({ start: ss, end: se, title: st, ...(detail ? { detail } : {}), ...(findMentor(speaker) ? { speaker } : {}) });
  }
  sessions.sort((a, b) => a.start.localeCompare(b.start));

  const v = obj(d.venue);
  const venueName = text(v.name, EVENT_LIMITS.venueName);
  const map = httpsUrl(v.map);
  const venue: MentorEvent["venue"] = venueName
    ? {
        name: venueName,
        ...(text(v.room, EVENT_LIMITS.venueRoom) ? { room: text(v.room, EVENT_LIMITS.venueRoom) } : {}),
        address: text(v.address, EVENT_LIMITS.venueAddress),
        transit: para(v.transit, EVENT_LIMITS.venueTransit),
        checkin: para(v.checkin, EVENT_LIMITS.venueCheckin),
        ...(para(v.parking, EVENT_LIMITS.venueParking) ? { parking: para(v.parking, EVENT_LIMITS.venueParking) } : {}),
        ...(map ? { map, mapLabel: "지도 보기" } : {}),
      }
    : undefined;

  const email = text(d.submitEmail, EVENT_LIMITS.email);
  if (email && !EMAIL.test(email)) return { error: "제출 받을 메일 주소를 확인해 주세요." };
  const mentors = people(d.mentors);
  const ticketCount = Math.floor(Number(d.tickets) || 0);
  if (ticketCount < 0 || ticketCount > EVENT_LIMITS.tickets) return { error: `티켓은 0~${EVENT_LIMITS.tickets}장으로 적어 주세요.` };
  const ticketsUntil = text(d.ticketsUntil, 10) || last;
  if (ticketCount > 0) {
    if (!isDate(ticketsUntil)) return { error: "요청 마감일을 골라 주세요." };
    if (!mentors.length) return { error: "멘토 요청을 받으려면 멘토단을 1명 이상 골라 주세요." };
  }
  const highlight = para(d.highlight, EVENT_LIMITS.highlight);
  const titleLead = text(d.titleLead, EVENT_LIMITS.titleLead);
  const mentorsNote = text(d.mentorsNote, EVENT_LIMITS.mentorsNote);

  const event: MentorEvent = {
    slug,
    ...(titleLead ? { titleLead } : {}),
    title,
    subtitle: text(d.subtitle, EVENT_LIMITS.subtitle),
    tagline: para(d.tagline, EVENT_LIMITS.tagline),
    date,
    ...(last > date ? { until: last } : {}),
    start,
    end,
    ...(d.online === true ? { online: true } : {}),
    // 우주는 기본이라 적지 않는다
    ...(EVENT_BACKDROPS.some((b) => b.id === d.backdrop) && d.backdrop !== "space" ? { backdrop: d.backdrop as EventBackdrop } : {}),
    ...(highlight ? { highlight } : {}),
    ...(ticketCount > 0 ? { tickets: { total: ticketCount, until: ticketsUntil } } : {}),
    poster: "",
    featuredUntil: last,
    hosts: hosts.length ? hosts : ["온에어플래닛"],
    program,
    speakers: people(d.speakers),
    mentors,
    sessions,
    ...(venue ? { venue } : {}),
    ...(mentorsNote ? { mentorsNote } : {}),
    ...(email ? { wrapUp: { email } } : {}),
  };
  return { event };
}

/** 새 행사 주소: 적은 것이 있으면 그것 (영문 소문자 · 숫자 · -), 없으면 날짜 + 짧은 글자 */
export function newEventSlug(wanted: unknown, date: string, random: string, taken: (slug: string) => boolean): { slug: string } | { error: string } {
  const w = text(wanted, EVENT_LIMITS.slug).toLowerCase();
  if (w) {
    if (!SLUG_PATTERN.test(w)) return { error: "행사 주소는 영문 소문자 · 숫자 · -로 3~40자로 적어 주세요." };
    if (taken(w)) return { error: "같은 주소의 행사가 이미 있습니다. 다른 주소를 적어 주세요." };
    return { slug: w };
  }
  const slug = `event-${date.replace(/-/g, "")}-${random}`;
  return taken(slug) ? { error: "잠시 후 다시 저장해 주세요." } : { slug };
}

const codeSlugs = new Set(events.map((e) => e.slug));

/** 사이트 관리에서 만든 행사 (코드 행사와 주소가 겹치면 코드 행사가 이긴다) */
export function customEvents(s: SiteSettings): MentorEvent[] {
  const out: MentorEvent[] = [];
  for (const [key, data] of s.events) {
    if (!key.startsWith(CUSTOM_KEY)) continue;
    const e = data.custom?.event;
    if (!e || e.slug !== key.slice(CUSTOM_KEY.length) || codeSlugs.has(e.slug)) continue;
    out.push(e);
  }
  return out;
}

export const allEvents = (s: SiteSettings): MentorEvent[] => [...events, ...customEvents(s)];
export const findEventIn = (slug: string | null | undefined, s: SiteSettings) => (slug ? allEvents(s).find((e) => e.slug === slug) ?? null : null);
export const isCustomEvent = (slug: string, s: SiteSettings) => !codeSlugs.has(slug) && Boolean(s.events.get(customKey(slug))?.custom);
export const eventsOfIn = (mentor: string, s: SiteSettings) => allEvents(s).filter((e) => e.speakers.includes(mentor) || e.mentors.includes(mentor));

/** 멘토 목록 위에 띄울 행사: 숨기지 않았고 안내 기간 안, 날짜 가까운 순 */
export const publicFeaturedEvents = (today: string, s: SiteSettings) =>
  allEvents(s).filter((e) => !eventHidden(e.slug, s) && today <= featuredUntilOf(e, s)).sort((a, b) => a.date.localeCompare(b.date));
