import { ifMissing, type Store } from "@/lib/mentoring/stores/shared";
import { STATUS } from "@/lib/pmf/showroom";
import { benefitOf } from "@/app/onair/benefits";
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
  /** 담거나 기록한 것의 번호 (support: · event: · mentor: …) */
  id?: string;
  kind: string;
  title: string;
  info: string;
  href?: string;
  date?: string;
  status?: string;
  past?: boolean;
};

export async function workspaceItems(lists: Record<Choice, string[]>, activity: Appointment[], store: Store, owner: string) {
  const ids = new Set([...lists.liked, ...lists.schedule, ...lists.recorded]);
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
        kind: "프로그램", title: [eventName(e), e.subtitle].filter(Boolean).join(" · "),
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
        kind: "지원사업", title: p.name, info: [benefitOf(p).label, p.agency || p.host, p.period].filter(Boolean).join(" · "),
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
        href: "/support/investors?firm=" + firm.id,
      });
    }
  }

  const history: WorkspaceItem[] = [];
  async function ideas() {
    const [posts, responses] = await Promise.all([
      store.listShowPosts().catch(ifMissing([])),
      store.listShowResponses(undefined, owner).catch(ifMissing([])),
    ]);
    const answered = new Map(responses.filter(r => r.owner === owner).map(r => [r.post, r.created_at]));
    for (const p of posts) {
      const visible = p.status === "public";
      const row = { kind: "PMF", title: p.title, info: p.tagline, href: "/pmf/" + p.id };
      if (visible && ids.has("idea:" + p.id)) entries.set("idea:" + p.id, row);
      const mine = p.owner === owner;
      const timestamp = mine ? p.created_at : answered.get(p.id);
      if (!timestamp || (!mine && !visible)) continue;
      const date = new Date(Date.parse(timestamp) + 9 * 3600000).toISOString().slice(0, 10);
      history.push({
        ...row, date, info: [date, p.tagline].filter(Boolean).join(" · "),
        status: mine ? "내 아이디어 · " + STATUS[p.status] : "응답 완료",
        href: visible ? row.href : "/pmf/new?edit=" + p.id,
      });
    }
  }

  entries.set("diagnosis", { kind: "PMF", title: "자가 진단", info: "진단 이어가기", href: "/universe/pmf" });
  entries.set("crew", { kind: "멘토링", title: "창업 고민별 1:1 멘토 상담", info: "멘토단 보기", href: "/universe/mentor" });
  await Promise.all([peopleAndEvents(), programs(), investors(), ideas()]);

  const resolve = (id: string): WorkspaceItem => ({ ...entries.get(id) ?? {
    kind: "비공개", title: "현재 확인할 수 없는 항목입니다.", info: "",
  }, id });
  const booked = new Set<string>();
  const calendar: WorkspaceItem[] = [];
  for (const a of activity) {
    const eventId = a.event && "event:" + a.event;
    if (eventId) {
      const event = entries.get(eventId);
      const item = event ? { ...event, ...(!a.redo && { id: eventId }), info: [event.info, names.get(a.mentor)].filter(Boolean).join(" · "), status: a.status, href: a.redo && event.href
        ? event.href + "?redo=" + encodeURIComponent(a.redo) + "#request" : event.href }
        : { kind: "행사 멘토링", title: a.title, status: a.status, info: "" };
      if (a.cancelled) {
        history.push({ ...item, kind: "행사 멘토링", past: true });
        continue;
      }
      if (booked.has(eventId)) continue;
      booked.add(eventId);
      calendar.push(item);
    } else {
      calendar.push({
        kind: "멘토링", title: a.title, date: a.date, status: a.status,
        info: [a.date || "날짜 협의 중", a.time, names.get(a.mentor)].filter(Boolean).join(" · "),
        past: a.status === "완료" || (!!a.date && a.date < today),
      });
    }
  }
  // 직접 담은 일정은 신청·참여 이력에서 제외한다.
  history.push(...calendar.map(item => item.kind === "프로그램" ? { ...item, kind: "행사 멘토링" } : item));
  for (const id of lists.recorded) {
    const item = entries.get(id);
    if (item) history.push({ ...item, id, status: id.startsWith("support:") ? "신청 · 직접 기록" : "참석 · 직접 기록" });
  }
  history.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
  for (const id of lists.schedule) if (!booked.has(id)) calendar.push(resolve(id));
  calendar.sort((a, b) => Number(!!a.past) - Number(!!b.past) ||
    ((a.date || "9999").localeCompare(b.date || "9999") || a.info.localeCompare(b.info)) * (a.past ? -1 : 1));
  return { saved: lists.liked.map(resolve), calendar, history };
}
