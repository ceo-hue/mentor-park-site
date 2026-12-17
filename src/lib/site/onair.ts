import "server-only";
import { mentors, defaultMentor } from "@/content/mentors";
import { eventName, eventPath, todayKST, type MentorEvent } from "@/content/events";
import { mentorActivities } from "@/content/site";
import { getStore, mentorsReady } from "@/lib/mentoring/store";
import { siteSettings } from "@/lib/site/settings";
import { eventHidden, mentorHidden } from "@/lib/site/overrides";
import { allEvents, publicFeaturedEvents } from "@/lib/site/custom-events";
import { eventWhen } from "@/app/mentoring/events/format";
import { bySchedule, indexCatalog, koreaMinute, type Program } from "@/app/support/catalog";
import programs from "../../../public/support/programs.json";

/**
 * ON AIR 광장: 지금 온에어플래닛에서 열려 있는 일을 한 화면에 모은다.
 * 공개된 내용과 숫자만 담는다. 신청자 이름 · 연락처 · 기업 이름은 넣지 않는다.
 */

export type { PlazaState } from "./onair-state";
import { plazaState, type PlazaState } from "./onair-state";

export type PlazaEvent = {
  key: string;
  name: string;
  line: string;
  /** 보이는 일시 (예: 12월 9일 (수) 10:00–17:00) */
  when: string;
  /** 정렬용 YYYY-MM-DD 또는 YYYY */
  date: string;
  state: PlazaState;
  href: string;
  external: boolean;
  poster: string;
  place: string;
  /** 멘토 요청 티켓 (받는 행사만) */
  tickets: { left: number | null; total: number; until: string; open: boolean } | null;
  /** 연사 · 멘토단 slug */
  mentors: string[];
};

export type PlazaMentor = {
  slug: string;
  name: string;
  title: string;
  photo: string;
  tags: string[];
};

export type Plaza = {
  today: string;
  stats: { mentors: number; requestsWeek: number | null; activeProjects: number | null; openPrograms: number; eventsHeld: number };
  events: PlazaEvent[];
  mentors: PlazaMentor[];
  /** 위쪽 행사 배너: 지금 열렸거나 다가오거나 안내 기간 안인 행사 (서버에서만 쓴다) */
  banners: MentorEvent[];
};

const DAY = 86_400_000;

/** 지금 접수 중인 지원사업 공고 수 (지원사업 찾기와 같은 기준) */
export function openPrograms(minute = koreaMinute()) {
  return bySchedule(indexCatalog(programs as Program[]), minute).filter((p) => p.status === "접수 중").length;
}


export async function plaza(now = Date.now()): Promise<Plaza> {
  const [, settings] = await Promise.all([mentorsReady(), siteSettings()]);
  const store = getStore();
  const today = todayKST();
  const shownMentors = mentors.filter((m) => !mentorHidden(m.slug, settings));
  const known = new Set(shownMentors.map((m) => m.slug));
  const site = allEvents(settings).filter((e) => !eventHidden(e.slug, settings));

  const used = await Promise.all(site.map((e) =>
    e.tickets ? (store?.listEventRequests(e.slug).then((r) => r.length).catch(() => null) ?? Promise.resolve(null)) : Promise.resolve(null)));

  const siteEvents: PlazaEvent[] = site.map((e, i) => {
    const left = e.tickets && used[i] !== null ? Math.max(0, e.tickets.total - (used[i] as number)) : null;
    return {
      key: e.slug,
      name: eventName(e),
      line: e.tagline || e.subtitle,
      when: eventWhen(e),
      date: e.date,
      state: plazaState(e, today, left),
      href: eventPath(e.slug),
      external: false,
      poster: e.poster,
      place: e.online ? "비대면 온라인" : e.venue?.name ?? "",
      tickets: e.tickets ? { left, total: e.tickets.total, until: e.tickets.until, open: today <= e.tickets.until && left !== 0 } : null,
      mentors: [...new Set([...e.speakers, ...e.mentors])].filter((s) => known.has(s)),
    };
  });

  const { pmf, workshop, ir, lecture } = mentorActivities;
  const records: PlazaEvent[] = [pmf, workshop, ir, lecture].map((r, i) => ({
    key: `record-${i}`,
    name: r.title,
    line: r.role,
    when: r.year ?? "온라인",
    date: r.year ?? "",
    state: "past",
    href: r.url,
    external: true,
    poster: "",
    place: "",
    tickets: null,
    mentors: known.has(defaultMentor.slug) ? [defaultMentor.slug] : [],
  }));

  // 숫자: 못 읽으면 null (화면에서 숨긴다)
  const weekAgo = new Date(now - 7 * DAY).toISOString();
  const [requestsWeek, activeProjects] = await Promise.all([
    store?.listAllInquiries().then((all) => all.filter((q) => q.created_at >= weekAgo).length).catch(() => null) ?? null,
    store?.listProjects().then((all) => all.filter((p) => p.status === "active").length).catch(() => null) ?? null,
  ]);

  const events = [...siteEvents, ...records];
  const featured = new Set(publicFeaturedEvents(today, settings).map((e) => e.slug));
  const banners = site.filter((e, i) => featured.has(e.slug) || siteEvents[i].state !== "past")
    .sort((a, b) => a.date.localeCompare(b.date));
  return {
    today,
    stats: {
      mentors: shownMentors.length,
      requestsWeek,
      activeProjects,
      openPrograms: openPrograms(),
      eventsHeld: events.filter((e) => e.state === "past").length,
    },
    events,
    mentors: shownMentors.map((m) => ({ slug: m.slug, name: m.name, title: m.title, photo: m.photo, tags: m.tags.slice(0, 3) })),
    banners,
  };
}
