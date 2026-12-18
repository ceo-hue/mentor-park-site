import type { Appointment, Choice } from "@/lib/mentoring/member-plaza";
import { eventName, eventPath, todayKST } from "@/content/events";
import { mentors } from "@/content/mentors";
import { mentorActivities } from "@/content/site";
import { mentorsReady } from "@/lib/mentoring/store";
import { siteSettings } from "@/lib/site/settings";
import { eventHidden, mentorHidden } from "@/lib/site/overrides";
import { allEvents } from "@/lib/site/custom-events";
import { eventWhen, lastDay } from "../../events/format";
import { getStatus, koreaMinute } from "@/app/support/catalog";

export type WorkspaceItem = {
  kind: string;
  title: string;
  info: string;
  href?: string;
  date?: string;
  status?: string;
  past?: boolean;
};

export async function workspaceItems(lists: Record<Choice, string[]>, activity: Appointment[]) {
  const ids = new Set([...lists.liked, ...lists.schedule]);
  for (const item of activity) if (item.event) ids.add("event:" + item.event);
  const needs = (prefix: string) => [...ids].some(id => id.startsWith(prefix));
  const entries = new Map<string, WorkspaceItem>();
  const names = new Map<string, string>();
  const today = todayKST();

  async function peopleAndEvents() {
    if (!activity.length && !needs("mentor:") && !needs("event:")) return;
    const [settings] = await Promise.all([siteSettings(), mentorsReady()]);
    for (const m of mentors) {
      if (mentorHidden(m.slug, settings)) continue;
      names.set(m.slug, m.name + " 멘토");
      if (ids.has("mentor:" + m.slug)) entries.set("mentor:" + m.slug, {
        kind: "멘토", title: m.name, info: m.title, href: "/mentoring/mentors/" + m.slug,
      });
    }
    if (!needs("event:")) return;
    for (const e of allEvents(settings)) {
      if (!ids.has("event:" + e.slug) || eventHidden(e.slug, settings)) continue;
      entries.set("event:" + e.slug, {
        kind: "행사·교육", title: [eventName(e), e.subtitle].filter(Boolean).join(" · "),
        info: [eventWhen(e), e.online ? "온라인" : e.venue?.name].filter(Boolean).join(" · "),
        date: e.date, past: lastDay(e) < today, href: eventPath(e.slug),
      });
    }
    const { pmf, workshop, ir, lecture } = mentorActivities;
    [pmf, workshop, ir, lecture].forEach((e, i) => entries.set("event:record-" + i, {
      kind: "행사 기록", title: e.title, info: e.role, href: e.url, past: true,
    }));
  }

  async function programs() {
    if (!needs("support:")) return;
    const { supportCatalog } = await import("@/lib/support/catalog-server");
    const minute = koreaMinute();
    for (const p of (await supportCatalog()).programs) {
      if (!ids.has("support:" + p.id)) continue;
      const status = getStatus(p, minute);
      entries.set("support:" + p.id, {
        kind: "지원사업", title: p.name, info: [p.agency || p.host, p.period].filter(Boolean).join(" · "),
        href: "/support?notice=" + p.id, status, past: status === "마감",
        date: p.end?.slice(0, 8).replace(/(....)(..)(..)/, "$1-$2-$3"),
      });
    }
  }

  async function investors() {
    if (!needs("investor:")) return;
    const { default: data } = await import("../../../../../public/support/investors.json");
    for (const firm of data.firms) {
      if (ids.has("investor:" + firm.id)) entries.set("investor:" + firm.id, {
        kind: "투자사", title: firm.name, info: firm.kinds.join(" · ").toUpperCase(),
        href: "/support/investors?q=" + encodeURIComponent(firm.name),
      });
    }
  }

  async function ideas() {
    if (!needs("idea:")) return;
    const { publicPosts } = await import("@/lib/pmf/showroom-server");
    for (const p of (await publicPosts()).posts) {
      if (ids.has("idea:" + p.id)) entries.set("idea:" + p.id, {
        kind: "아이디어", title: p.title, info: p.tagline, href: "/pmf/" + p.id,
      });
    }
  }

  entries.set("diagnosis", { kind: "PMF", title: "자가 진단", info: "진단 이어가기", href: "/universe/pmf" });
  entries.set("crew", { kind: "멘토링", title: "창업 고민별 1:1 멘토 상담", info: "멘토단 보기", href: "/universe/mentor" });
  await Promise.all([peopleAndEvents(), programs(), investors(), ideas()]);

  const resolve = (id: string): WorkspaceItem => entries.get(id) ?? {
    kind: "비공개", title: "현재 확인할 수 없는 항목입니다.", info: "",
  };
  const booked = new Set<string>();
  const calendar: WorkspaceItem[] = [];
  for (const a of activity) {
    const eventId = a.event && "event:" + a.event;
    if (eventId) {
      if (booked.has(eventId)) continue;
      booked.add(eventId);
      const event = entries.get(eventId);
      calendar.push(event ? { ...event, status: a.status } : { kind: "행사 멘토링", title: a.title, status: a.status, info: "" });
    } else {
      calendar.push({
        kind: "멘토링", title: a.title, date: a.date, status: a.status,
        info: [a.date || "날짜 협의 중", a.time, names.get(a.mentor)].filter(Boolean).join(" · "),
        past: a.status === "완료" || (!!a.date && a.date < today),
      });
    }
  }
  for (const id of lists.schedule) if (!booked.has(id)) calendar.push(resolve(id));
  calendar.sort((a, b) => Number(!!a.past) - Number(!!b.past) ||
    ((a.date || "9999").localeCompare(b.date || "9999") || a.info.localeCompare(b.info)) * (a.past ? -1 : 1));
  return { saved: lists.liked.map(resolve), calendar };
}
