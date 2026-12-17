/**
 * 방문 기록을 사이트 관리 화면의 숫자로 묶는다 (순수 함수: 저장소·쿠키를 쓰지 않는다).
 * 날짜는 모두 한국 시간(KST) YYYY-MM-DD.
 */
import type { SiteVisit } from "./visits";

const KST = 9 * 60 * 60 * 1000;

/** ISO 시각 → 한국 날짜 */
export const kstDate = (iso: string) => new Date(new Date(iso).getTime() + KST).toISOString().slice(0, 10);

/** 날짜 더하기 (YYYY-MM-DD) */
export function addDays(date: string, n: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** 이 기간(오늘 포함 days일)의 첫날 */
export const periodStart = (today: string, days: number) => addDays(today, -(Math.max(1, days) - 1));

/** 사용자: 로그인한 사람은 그 사람으로, 아니면 익명 방문자(브라우저)로 */
export type UserKind = "mentor" | "admin" | "company" | "visitor";
export const kindOfKey = (key: string): UserKind => (key.startsWith("mentor:") ? "mentor" : key === "admin" ? "admin" : key.startsWith("company:") ? "company" : "visitor");

export type Count = { views: number; visitors: number };

export type TrafficUser = {
  /** "mentor:slug" · "admin" · "company:이메일" · "v:방문자번호" */
  key: string;
  kind: UserKind;
  views: number;
  /** 방문한 날 수 */
  days: number;
  first: string;
  last: string;
  /** 많이 본 페이지 (최대 3) */
  topPaths: { path: string; views: number }[];
  /** 마지막으로 쓴 기기 */
  device: string;
  /** 처음 들어온 곳 (다른 사이트에서 왔으면) */
  referrer: string;
};

export type TrafficSummary = {
  /** 기간 첫날 · 마지막 날(오늘) */
  from: string;
  to: string;
  total: Count;
  today: Count;
  /** 날마다 (빈 날도 0으로) */
  daily: ({ date: string } & Count)[];
  pages: ({ path: string } & Count)[];
  referrers: { host: string; views: number }[];
  devices: { device: string; views: number }[];
  /** 기간 안 구분별 사람 수 (목록을 줄이기 전에 센다) */
  kinds: Record<UserKind, number>;
  /** 사람마다 처음 들어온 곳 (host, ""는 직접 들어옴) */
  sources: { host: string; people: number }[];
  /** 사람마다 마지막에 쓴 기기 종류 (모바일 · PC · 태블릿) */
  deviceKinds: { kind: string; people: number }[];
  /** 하루만 온 사람 · 이틀 이상 온 사람 */
  revisit: { once: number; again: number };
  /** 페이지를 따라간 사람 수: [시작, 멘토 소개를 본 사람, 그중 멘토 한 명의 페이지까지 본 사람] */
  flow: { all: [number, number, number]; event: [number, number, number] };
  /** 시간대별 페이지뷰 (한국 시간 0~23시). 7일 이하는 날짜별, 30일은 요일별 줄 */
  heat: { by: "date" | "weekday"; rows: { key: string; cells: number[] }[] };
  /** 로그인한 사람(멘토·기업·관리자)은 모두, 익명 방문자는 최근 것부터 limits.users명까지 */
  users: TrafficUser[];
};

export type SummaryLimits = { pages: number; referrers: number; users: number; /** 목록을 줄여도 꼭 넣을 사람 */ keep?: string | null };

/**
 * 방문마다 사용자 key. 같은 브라우저에서 나중에 로그인했으면 그 전의 익명 방문도 그 사람으로 본다.
 * 로그인 기록보다 뒤의 익명 방문(로그아웃한 뒤 · 같은 컴퓨터를 다른 사람이 쓸 때)은 익명 방문자로 둔다.
 */
export function userKeys(visits: readonly SiteVisit[]) {
  const latestWho = new Map<string, { who: string; at: string }>();
  for (const v of visits) {
    if (!v.who) continue;
    const seen = latestWho.get(v.visitor);
    if (!seen || v.created_at > seen.at) latestWho.set(v.visitor, { who: v.who, at: v.created_at });
  }
  return (v: SiteVisit) => {
    if (v.who) return v.who;
    const w = latestWho.get(v.visitor);
    return w && v.created_at <= w.at ? w.who : `v:${v.visitor}`;
  };
}

const top = <T,>(m: Map<string, T>, score: (x: T) => number, n: number) => [...m.entries()].sort((a, b) => score(b[1]) - score(a[1]) || a[0].localeCompare(b[0])).slice(0, n);

/** 기간(오늘 포함 days일)의 방문을 묶는다 */
export function summarize(visits: readonly SiteVisit[], today: string, days: number, limits: SummaryLimits = { pages: 30, referrers: 15, users: 300 }): TrafficSummary {
  const from = periodStart(today, days);
  const keyOf = userKeys(visits);
  const inRange = visits.filter((v) => {
    const d = kstDate(v.created_at);
    return d >= from && d <= today;
  });

  const daily = new Map<string, { views: number; people: Set<string> }>();
  for (let d = from; d <= today; d = addDays(d, 1)) daily.set(d, { views: 0, people: new Set() });
  const pages = new Map<string, { views: number; people: Set<string> }>();
  const refs = new Map<string, number>();
  const devices = new Map<string, number>();
  const users = new Map<string, { views: number; days: Set<string>; first: string; last: string; paths: Map<string, number>; device: string; referrer: string; firstRef: string }>();
  const everyone = new Set<string>();
  const byDate = days <= 7;
  const heat = new Map<string, number[]>();
  if (byDate) for (let d = from; d <= today; d = addDays(d, 1)) heat.set(d, Array(24).fill(0));
  else for (const w of WEEK_ORDER) heat.set(String(w), Array(24).fill(0));

  for (const v of inRange) {
    const d = kstDate(v.created_at);
    const key = keyOf(v);
    everyone.add(key);
    const day = daily.get(d)!;
    day.views++;
    day.people.add(key);
    const p = pages.get(v.path) ?? { views: 0, people: new Set<string>() };
    p.views++;
    p.people.add(key);
    pages.set(v.path, p);
    if (v.referrer) refs.set(v.referrer, (refs.get(v.referrer) ?? 0) + 1);
    if (v.device) devices.set(v.device, (devices.get(v.device) ?? 0) + 1);
    const u = users.get(key) ?? { views: 0, days: new Set<string>(), first: v.created_at, last: v.created_at, paths: new Map<string, number>(), device: v.device, referrer: "", firstRef: v.created_at };
    u.views++;
    u.days.add(d);
    if (v.created_at < u.first) u.first = v.created_at;
    if (v.created_at >= u.last) {
      u.last = v.created_at;
      u.device = v.device || u.device;
    }
    if (v.referrer && (!u.referrer || v.created_at < u.firstRef)) {
      u.referrer = v.referrer;
      u.firstRef = v.created_at;
    }
    u.paths.set(v.path, (u.paths.get(v.path) ?? 0) + 1);
    users.set(key, u);
    const { hour, weekday } = kstClock(v.created_at);
    const row = heat.get(byDate ? d : String(weekday));
    if (row) row[hour]++;
  }

  const sources = new Map<string, number>();
  const deviceKinds = new Map<string, number>();
  const revisit = { once: 0, again: 0 };
  const flowAll: [number, number, number] = [0, 0, 0];
  const flowEvent: [number, number, number] = [0, 0, 0];
  for (const u of users.values()) {
    sources.set(u.referrer, (sources.get(u.referrer) ?? 0) + 1);
    const kind = (u.device || "").split(" · ")[0] || "모름";
    deviceKinds.set(kind, (deviceKinds.get(kind) ?? 0) + 1);
    if (u.days.size >= 2) revisit.again++;
    else revisit.once++;
    const paths = [...u.paths.keys()];
    const sawList = paths.some((p) => p === "/onair" || p === "/mentoring/mentors" || p.startsWith("/mentoring/mentors/"));
    const sawProfile = paths.some((p) => p.startsWith("/mentoring/mentors/"));
    const sawEvent = paths.some((p) => p.startsWith("/events/"));
    flowAll[0]++;
    if (sawList) flowAll[1]++;
    if (sawProfile) flowAll[2]++;
    if (sawEvent) {
      flowEvent[0]++;
      if (sawList) flowEvent[1]++;
      if (sawProfile) flowEvent[2]++;
    }
  }

  const todayRow = daily.get(today);
  const kinds: Record<UserKind, number> = { mentor: 0, admin: 0, company: 0, visitor: 0 };
  for (const key of users.keys()) kinds[kindOfKey(key)]++;
  const byLast = [...users.entries()].sort((a, b) => b[1].last.localeCompare(a[1].last));
  // 로그인한 사람은 몇 명 안 되므로 모두 남기고, 익명 방문자만 최근 것부터 줄인다
  let anonymous = 0;
  const listed = byLast.filter(([key]) => kindOfKey(key) !== "visitor" || key === limits.keep || anonymous++ < limits.users);
  return {
    from,
    to: today,
    total: { views: inRange.length, visitors: everyone.size },
    today: { views: todayRow?.views ?? 0, visitors: todayRow?.people.size ?? 0 },
    daily: [...daily.entries()].map(([date, x]) => ({ date, views: x.views, visitors: x.people.size })),
    pages: top(pages, (x) => x.views, limits.pages).map(([path, x]) => ({ path, views: x.views, visitors: x.people.size })),
    referrers: top(refs, (x) => x, limits.referrers).map(([host, views]) => ({ host, views })),
    devices: top(devices, (x) => x, 10).map(([device, views]) => ({ device, views })),
    kinds,
    sources: [...sources.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([host, people]) => ({ host, people })),
    deviceKinds: [...deviceKinds.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([kind, people]) => ({ kind, people })),
    revisit,
    flow: { all: flowAll, event: flowEvent },
    heat: { by: byDate ? "date" : "weekday", rows: [...heat.entries()].map(([key, cells]) => ({ key, cells })) },
    users: listed.map(([key, u]) => ({
        key,
        kind: kindOfKey(key),
        views: u.views,
        days: u.days.size,
        first: u.first,
        last: u.last,
        topPaths: top(u.paths, (x) => x, 3).map(([path, views]) => ({ path, views })),
        device: u.device,
        referrer: u.referrer,
      })),
  };
}

/** 요일 줄 순서: 월 화 수 목 금 토 일 (Date의 요일 번호) */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

/** 한국 시간의 시(0~23)와 요일(0=일) */
export function kstClock(iso: string) {
  const t = new Date(Date.parse(iso) + 9 * 60 * 60 * 1000);
  return { hour: t.getUTCHours(), weekday: t.getUTCDay() };
}

/** 한 사람의 날짜별 페이지뷰 (한국 날짜) */
export function userDaily(visits: readonly SiteVisit[], key: string) {
  const keyOf = userKeys(visits);
  const out: Record<string, number> = {};
  for (const v of visits) {
    if (keyOf(v) !== key) continue;
    const d = kstDate(v.created_at);
    out[d] = (out[d] ?? 0) + 1;
  }
  return out;
}

/** 한 사용자의 방문 기록 (최근 것부터) */
export function userVisits(visits: readonly SiteVisit[], key: string, limit = 200): SiteVisit[] {
  const keyOf = userKeys(visits);
  return visits
    .filter((v) => keyOf(v) === key)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, limit);
}

/** 이 주소(또는 그 아래)를 본 횟수·사람 수 */
export function pathCount(visits: readonly SiteVisit[], prefix: string): Count {
  const keyOf = userKeys(visits);
  const hit = visits.filter((v) => v.path === prefix || v.path.startsWith(`${prefix}/`));
  return { views: hit.length, visitors: new Set(hit.map(keyOf)).size };
}

/** 사람(key)마다 마지막 방문 시각 */
export function lastSeen(visits: readonly SiteVisit[]) {
  const keyOf = userKeys(visits);
  const m = new Map<string, string>();
  for (const v of visits) {
    const k = keyOf(v);
    const at = m.get(k);
    if (!at || v.created_at > at) m.set(k, v.created_at);
  }
  return m;
}
