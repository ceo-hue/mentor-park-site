import "server-only";
import { unstable_cache } from "next/cache";
import type { Program } from "@/app/support/catalog";
import programs from "../../../public/support/programs.json";
import institutions from "../../../public/support/institutions.json";
import { placeReader } from "./place-of";
import { smallBusinessFeed } from "./sbiz24";
import { fanfanFeed } from "./fanfandaero";
import { koccaFeed } from "./kocca";
import { msitRecent } from "./msit";
import { collectBoard, publicBoards } from "./special-feeds";
import { checkDocuments } from "./documents";
import { openBudget } from "./grant-budget";
import { analyzePending } from "./analyze-grants";
import { getStore } from "@/lib/mentoring/store";
import { ifMissing, type SupportFeed } from "@/lib/mentoring/stores/shared";
import { bizinfoItems, catalogOf, fromBizinfo, fromKstartup, kstartupPage, mergeFeed, type FeedProgram } from "./feed";

/** 원장님이 정리한 기본 목록 (scripts/import-support.py로 만든다) */
const master = programs as Program[];
const placeOf = placeReader(master, institutions.institutions as { name: string; region: string; district: string }[]);
// 개발 서버의 페이지와 예약 경로는 모듈 캐시를 공유하지 않을 수 있다.
const TTL = process.env.NODE_ENV === "development" ? 0 : 60_000;
let memo: { at: number; programs: FeedProgram[]; updated: string | null } | null = null;

/** 예약 수집이 설정되지 않은 환경에서도 공고를 제공한다. 인증키는 캐시 인수에 넣지 않는다. */
const publicAnnouncements = unstable_cache(async () => {
  const day = koreaDay(Date.now());
  const rows = await kstartup(plainKey(process.env.KSTARTUP_API_KEY!), day, AbortSignal.timeout(8000));
  return mergeFeed([], rows, master, day);
}, ["kstartup-announcements-v5"], { revalidate: 3600 });

/** K-스타트업이 이미 마감한 공고. 신청 목록에는 나오지 않고 지난 공고로만 본다. 하루에 한 번 받는다 */
const closedAnnouncements = unstable_cache(async () =>
  kstartupClosed(plainKey(process.env.KSTARTUP_API_KEY!), koreaDay(Date.now()), AbortSignal.timeout(20_000)),
["kstartup-closed-v1"], { revalidate: 86_400 });

/** 기본 목록 + 자동 수집한 공고 */
export async function supportCatalog() {
  if (memo && Date.now() - memo.at < TTL) return memo;
  const [feed, semas, fanfan, kocca, msit, closed] = await Promise.all([
    getStore()?.getSupportFeed().catch(() => null),
    smallBusinessFeed(),
    fanfanFeed(),
    koccaFeed().catch(() => null),
    msitRecent(),
    // 처음 받는 날에는 오래 걸릴 수 있어 화면이 기다리지 않게 한다
    process.env.KSTARTUP_API_KEY ? Promise.race([closedAnnouncements().catch(() => []), new Promise<FeedProgram[]>(done => setTimeout(done, 3000, []))]) : [],
  ]);
  let items = feed?.items ?? [];
  if (process.env.KSTARTUP_API_KEY && (!process.env.CRON_SECRET || !feed?.report?.kstartup?.ok)) {
    const announcements = await publicAnnouncements().catch(() => null);
    if (announcements) {
      const ids = new Set(announcements.map(p => p.id));
      items = [...items.filter(p => !ids.has(p.id)), ...announcements];
    }
  }
  const additions = [...items, ...semas.notices, ...fanfan.notices, ...(kocca?.notices ?? []), ...msit];
  const open = new Set(additions.map(p => p.id));
  additions.push(...closed.filter(p => !open.has(p.id)));
  memo = { at: Date.now(), programs: catalogOf(master, additions), updated: feed?.updated_at ?? null };
  return memo;
}

const koreaDay = (now: number) => new Date(now + 9 * 3_600_000).toISOString().slice(0, 10).replace(/-/g, "");
// 공공데이터포털은 '인코딩' 키를 주기도 한다. 한 번 풀어서 다시 감싼다.
const plainKey = (key: string) => (key.includes("%") ? decodeURIComponent(key) : key).trim();

async function getJson(url: string, signal: AbortSignal) {
  const res = await fetch(url, { cache: "no-store", signal: AbortSignal.any([signal, AbortSignal.timeout(25_000)]) });
  if (!res.ok) throw Error(res.status === 401 || res.status === 403 ? "인증키 확인 필요" : res.status === 429 ? "하루 호출 한도 초과" : "HTTP " + res.status);
  return res.json();
}

async function bizinfo(key: string, day: string, signal: AbortSignal) {
  const query = new URLSearchParams({ crtfcKey: key, dataType: "json", searchCnt: "0" });
  const data = await getJson("https://www.bizinfo.go.kr/uss/rss/bizinfoApi.do?" + query, signal);
  if (data?.reqErr) throw Error(String(data.reqErr));
  return bizinfoItems(data).map(r => fromBizinfo(r, day)).filter((p): p is FeedProgram => !!p);
}

/** 마감된 공고 가운데 최근 것 6쪽. 자료가 새 공고부터인지 옛 공고부터인지는 첫 쪽의 날짜로 안다 */
async function kstartupClosed(key: string, day: string, signal: AbortSignal) {
  const size = 100, pages = 6;
  const read = async (page: number) => {
    const query = new URLSearchParams({ serviceKey: key, page: String(page), perPage: String(size), returnType: "json" });
    query.set("cond[rcrt_prgs_yn::EQ]", "N");
    const { items, total } = kstartupPage(await getJson("https://apis.data.go.kr/B552735/kisedKstartupService02/getAnnouncementInformation02?" + query, signal));
    return { total, rows: items.map(r => fromKstartup(r, day)).filter((p): p is FeedProgram => !!p?.end && p.end.slice(0, 8) < day).map(p => ({ ...p, ...placeOf(p) })) };
  };
  const first = await read(1), last = Number.isFinite(first.total) ? Math.ceil(first.total / size) : 1;
  const old = last > pages && first.rows.every(p => p.end!.slice(0, 4) < String(Number(day.slice(0, 4)) - 1));
  const rest = old ? Array.from({ length: pages }, (_, i) => last - i) : Array.from({ length: Math.min(pages, last) - 1 }, (_, i) => i + 2);
  return [...(old ? [] : first.rows), ...(await Promise.all(rest.map(read))).flatMap(r => r.rows)];
}

async function kstartup(key: string, day: string, signal: AbortSignal) {
  const out: FeedProgram[] = [];
  const size = 100;
  let read = 0;
  for (let page = 1; page <= 30; page++) {
    const query = new URLSearchParams({ serviceKey: key, page: String(page), perPage: String(size), returnType: "json" });
    query.set("cond[rcrt_prgs_yn::EQ]", "Y");
    const data = await getJson("https://apis.data.go.kr/B552735/kisedKstartupService02/getAnnouncementInformation02?" + query, signal);
    const { items, total } = kstartupPage(data);
    // API는 시·도까지만 알려 준다. 지도에 놓이도록 시·군·구를 채운다.
    for (const p of items.map(r => fromKstartup(r, day))) if (p) out.push({ ...p, ...placeOf(p) });
    read += items.length;
    // 한 쪽에 담기는 수를 API가 줄일 수 있어, 쪽 크기가 아니라 전체 수로 끝을 안다.
    if (!items.length || read >= total) break;
  }
  if (read && !out.length) throw Error("응답 항목 이름 확인 필요");
  return out;
}

const SOURCES = [
  { id: "bizinfo", env: "BIZINFO_API_KEY", run: bizinfo },
  { id: "kstartup", env: "KSTARTUP_API_KEY", run: kstartup },
] as const;

/**
 * 하루 한 번 공고를 받아 와 저장한다. 20시간 안에 이미 받았으면 아무것도 하지 않는다
 * (누가 여러 번 불러도 바깥 API를 더 부르지 않는다). 모든 수집처가 실패하면 어제 묶음을 그대로 둔다.
 */
let running: ReturnType<typeof refresh> | undefined;
export function refreshSupportFeed(now = Date.now()) {
  return running ??= refresh(now).finally(() => { running = undefined; });
}

async function refresh(now: number) {
  const deadline = AbortSignal.timeout(255_000);
  const store = getStore();
  if (!store) return { ok: false, reason: "storage" };
  const keys = SOURCES.flatMap(s => (process.env[s.env] ? [{ ...s, key: plainKey(process.env[s.env]!) }] : []));
  const boards = process.env.SUPPORT_PUBLIC_FEEDS === "on" ? Object.keys(publicBoards) as (keyof typeof publicBoards)[] : [];
  if (!keys.length && !boards.length) return { ok: false, reason: "no keys" };
  const previous = await store.getSupportFeed().catch(ifMissing(undefined));
  if (previous === undefined) return { ok: false, reason: "no table" };
  if (previous && now - Date.parse(previous.updated_at) < 20 * 3_600_000) {
    return { ok: true, skipped: true, updated: previous.updated_at };
  }
  const day = koreaDay(now);
  const collection = AbortSignal.timeout(90_000);
  const sources = [
    ...keys.map(s => ({ id:s.id, key:s.key, run:async () => ({ items:await s.run(s.key,day,collection), failed:0 }) })),
    ...boards.map(id => ({ id, key:"", run:() => collectBoard(id,day,collection) })),
  ];
  const runs = await Promise.allSettled(sources.map(s => s.run()));
  const report: SupportFeed["report"] = {};
  const fresh: FeedProgram[] = [];
  runs.forEach((r, i) => {
    const { id, key } = sources[i];
    if (r.status === "fulfilled") {
      const { items, failed } = r.value;
      report[id] = { ok:true, count:items.length, ...(failed ? {error:"상세 조회 실패 "+failed+"건"} : {}) };
      fresh.push(...items);
    } else {
      const error=key ? String(r.reason?.message ?? r.reason).replaceAll(key,"***").slice(0,120) : "공식 게시판 연결 또는 공고 형식 확인 필요";
      report[id] = { ok:false, count:0, error };
    }
  });
  if (!Object.values(report).some(r => r.ok)) return { ok: false, reason: "fetch", report };
  const items = mergeFeed(previous?.items ?? [], fresh, master, day);
  // 먼저 원문과 대기 상태를 저장한다. 다른 실행이 선점했다면 과금 요청을 보내지 않는다.
  const known = new Set(items.map(p => p.id));
  // 첨부는 Claude 분석에만 쓴다. 분석하지 않으면 공고문을 내려받지 않는다.
  const reads = !!process.env.ANTHROPIC_API_KEY?.trim();
  const existing: FeedProgram[] = !reads ? [] : master.filter(p => !known.has(p.id) && p.start && p.end &&
    p.start.slice(0,8) <= day && p.end.slice(0,8) >= day).map(p => ({...p}));
  const budget = openBudget(previous?.usage ?? {}, day,
    process.env.ANTHROPIC_API_KEY?.trim() ? (items.length + existing.length) * 2 : 0);
  const claimed = await store.saveSupportFeed({ items, report, usage:budget.reserved }, previous?.updated_at ?? null);
  if (claimed === false) return { ok: true, skipped: true };
  memo = null;
  if (!reads) return { ok: true, added: items.length, report };
  const docs = await checkDocuments([...items, ...existing], day, AbortSignal.any([deadline, AbortSignal.timeout(95_000)]));
  for (const p of existing) if (p.documents) items.push(p);
  report.attachments = docs.report;
  report.claude = await analyzePending(items.filter(p=>!docs.deferred.has(p.id)), day, deadline, budget, docs.pages);
  await store.saveSupportFeed({ items, report, usage:budget.usage });
  memo = null;
  return { ok: true, added: items.length, report };
}
