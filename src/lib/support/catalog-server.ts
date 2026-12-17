import "server-only";
import type { Program } from "@/app/support/catalog";
import programs from "../../../public/support/programs.json";
import { getStore } from "@/lib/mentoring/store";
import { ifMissing } from "@/lib/mentoring/stores/shared";
import { bizinfoItems, catalogOf, fromBizinfo, fromKstartup, kstartupItems, mergeFeed, type FeedProgram } from "./feed";

/** 원장님이 정리한 기본 목록 (scripts/import-support.py로 만든다) */
const master = programs as Program[];
const TTL = 10 * 60_000;
let memo: { at: number; programs: Program[]; updated: string | null } | null = null;

/** 기본 목록 + 매일 자동 수집한 공고. 저장소를 못 읽으면 기본 목록만 */
export async function supportCatalog() {
  if (memo && Date.now() - memo.at < TTL) return memo;
  const feed = await getStore()?.getSupportFeed().catch(() => null) ?? null;
  memo = { at: Date.now(), programs: catalogOf(master, feed?.items ?? []), updated: feed?.updated_at ?? null };
  return memo;
}

const koreaDay = () => new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10).replace(/-/g, "");
// 공공데이터포털은 '인코딩' 키를 주기도 한다. 한 번 풀어서 다시 감싼다.
const plainKey = (key: string) => (key.includes("%") ? decodeURIComponent(key) : key).trim();

async function getJson(url: string) {
  const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(25_000) });
  if (!res.ok) throw Error("HTTP " + res.status);
  return res.json();
}

async function bizinfo(key: string, day: string) {
  const query = new URLSearchParams({ crtfcKey: key, dataType: "json", searchCnt: "0" });
  const data = await getJson("https://www.bizinfo.go.kr/uss/rss/bizinfoApi.do?" + query);
  if (data?.reqErr) throw Error(String(data.reqErr));
  return bizinfoItems(data).map(r => fromBizinfo(r, day)).filter((p): p is FeedProgram => !!p);
}

async function kstartup(key: string, day: string) {
  const out: FeedProgram[] = [];
  const size = 200;
  for (let page = 1; page <= 25; page++) {
    const query = new URLSearchParams({ serviceKey: key, page: String(page), perPage: String(size), returnType: "json" });
    query.set("cond[rcrt_prgs_yn::EQ]", "Y");
    const data = await getJson("https://apis.data.go.kr/B552735/kisedKstartupService01/getAnnouncementInformation01?" + query);
    const items = kstartupItems(data);
    out.push(...items.map(r => fromKstartup(r, day)).filter((p): p is FeedProgram => !!p));
    if (items.length < size) break;
  }
  return out;
}

const SOURCES = [
  { id: "bizinfo", env: "BIZINFO_API_KEY", run: bizinfo },
  { id: "kstartup", env: "KSTARTUP_API_KEY", run: kstartup },
] as const;

/**
 * 하루 한 번 공고를 받아 와 저장한다. 20시간 안에 이미 받았으면 아무것도 하지 않는다
 * (누가 여러 번 불러도 바깥 API를 더 부르지 않는다). 두 곳 다 실패하면 어제 묶음을 그대로 둔다.
 */
export async function refreshSupportFeed(now = Date.now()) {
  const store = getStore();
  if (!store) return { ok: false, reason: "storage" };
  const keys = SOURCES.flatMap(s => (process.env[s.env] ? [{ ...s, key: plainKey(process.env[s.env]!) }] : []));
  if (!keys.length) return { ok: false, reason: "no keys" };
  const previous = await store.getSupportFeed().catch(ifMissing(undefined));
  if (previous === undefined) return { ok: false, reason: "no table" };
  if (previous && now - Date.parse(previous.updated_at) < 20 * 3_600_000) {
    return { ok: true, skipped: true, updated: previous.updated_at };
  }
  const day = koreaDay();
  const runs = await Promise.allSettled(keys.map(s => s.run(s.key, day)));
  const report: Record<string, { ok: boolean; count: number; error?: string }> = {};
  const fresh: FeedProgram[] = [];
  runs.forEach((r, i) => {
    const { id, key } = keys[i];
    if (r.status === "fulfilled") {
      report[id] = { ok: true, count: r.value.length };
      fresh.push(...r.value);
    } else {
      // 오류 문구에 키가 섞여 나오지 않게 지운다
      report[id] = { ok: false, count: 0, error: String(r.reason?.message ?? r.reason).replaceAll(key, "***").slice(0, 120) };
    }
  });
  if (!Object.values(report).some(r => r.ok)) return { ok: false, reason: "fetch", report };
  const items = mergeFeed(previous?.items ?? [], fresh, master, day);
  await store.saveSupportFeed({ items, report });
  memo = null;
  return { ok: true, added: items.length, report };
}
