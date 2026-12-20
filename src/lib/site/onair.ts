import { eventTickets } from "@/lib/mentoring/event-tickets";
import { publicPosts } from "@/lib/pmf/showroom-server";
import type { Stage } from "@/lib/pmf/showroom";
import "server-only";
import { mentors, defaultMentor } from "@/content/mentors";
import { eventName, eventPath, todayKST } from "@/content/events";
import { mentorActivities } from "@/content/site";
import { getStore, mentorsReady } from "@/lib/mentoring/store";
import { siteSettings } from "@/lib/site/settings";
import { eventHidden, mentorHidden, openCrew } from "@/lib/site/overrides";
import { allEvents, publicFeaturedEvents } from "@/lib/site/custom-events";
import { eventWhen, lastDay } from "@/app/mentoring/events/format";
import { getStatus, koreaMinute, type Program } from "@/app/support/catalog";
import { grantHighlights, type GrantHighlights } from "@/lib/support/grant-highlights";
import { supportCatalog } from "@/lib/support/catalog-server";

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
  ended: boolean;
  featured: boolean;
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
  summary: string;
  tags: string[];
};

/** PMF 참여(쇼룸)에 공개된 아이디어 */
export type PlazaIdea = { id: string; title: string; tagline: string; stage: Stage; region: string; resonance: number; responses: number; buy: number; created_at: string };

export type Plaza = {
  ideas: PlazaIdea[];
  minute: string;
  events: PlazaEvent[];
  mentors: PlazaMentor[];
  programs: (Program & { highlights?: GrantHighlights })[];
};

export async function plaza(): Promise<Plaza> {
  const [, settings] = await Promise.all([mentorsReady(), siteSettings()]);
  const store = getStore();
  const today = todayKST();
  const shownMentors = mentors.filter((m) => !mentorHidden(m.slug, settings));
  const known = new Set(shownMentors.map((m) => m.slug));
  const site = allEvents(settings).filter((e) => !eventHidden(e.slug, settings));

  const used = await Promise.all(site.map((e) =>
    e.tickets ? (store?.listEventRequests(e.slug).then((r) => eventTickets(r, e.tickets!.total).used).catch(() => null) ?? Promise.resolve(null)) : Promise.resolve(null)));

  const featured = new Set(publicFeaturedEvents(today, settings).map(e => e.slug));
  const siteEvents: PlazaEvent[] = site.map((e, i) => {
    const left = e.tickets && used[i] !== null ? Math.max(0, e.tickets.total - (used[i] as number)) : null;
    return {
      key: e.slug,
      name: [eventName(e), e.subtitle].filter(Boolean).join(" · "),
      line: e.tagline || e.subtitle,
      when: eventWhen(e),
      date: e.date,
      ended: today > lastDay(e),
      featured: featured.has(e.slug),
      state: plazaState(e, today, left),
      href: eventPath(e.slug),
      external: false,
      poster: e.poster,
      place: e.online ? "비대면 온라인" : e.venue?.name ?? "",
      tickets: e.tickets ? { left, total: e.tickets.total, until: e.tickets.until, open: today <= e.tickets.until && left !== null && left > 0 } : null,
      // 행사에서 잠깐 숨긴 멘토는 빼고 (연사는 그대로)
      mentors: [...new Set([...e.speakers, ...openCrew(e, settings)])].filter((s) => known.has(s)),
    };
  });

  const { pmf, workshop, ir, lecture } = mentorActivities;
  type Record = { title: string; role: string; year: string | null; url: string; when?: string; poster?: string; place?: string };
  const records: PlazaEvent[] = ([pmf, workshop, ir, lecture] as Record[]).map((r, i) => ({
    key: `record-${i}`,
    name: r.title,
    line: r.role,
    when: r.when || (r.year ?? "온라인"),
    date: r.year ?? "",
    state: "past",
    ended: true,
    featured: false,
    href: r.url,
    external: true,
    poster: r.poster ?? "",
    place: r.place ?? "",
    tickets: null,
    mentors: known.has(defaultMentor.slug) ? [defaultMentor.slug] : [],
  }));

  const minute = koreaMinute();
  const [{ programs }, shown] = await Promise.all([supportCatalog(), publicPosts().catch(() => ({ posts: [] }))]);
  const ideas: PlazaIdea[] = shown.posts.sort((a, b) => b.created_at.localeCompare(a.created_at)).map(p => ({
    id: p.id, title: p.title, tagline: p.tagline, stage: p.stage, region: p.region ?? "", created_at: p.created_at,
    resonance: p.summary.resonance, responses: p.summary.responses, buy: p.summary.switch.buy,
  }));
  return {
    ideas,
    minute,
    events: [...siteEvents, ...records],
    mentors: shownMentors.map(({ slug, name, title, photo, summary, tags }) => ({ slug, name, title, photo, summary, tags: tags.slice(0, 3) })),
    programs: programs.filter(p => getStatus(p, minute) === "접수 중")
      .sort((a, b) => a.end!.localeCompare(b.end!))
      .map(p => ({ ...p, highlights: p.highlights ?? grantHighlights(p) })),
  };
}
