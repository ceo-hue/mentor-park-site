import "server-only";
import { unstable_cache } from "next/cache";
import type { Program } from "@/app/support/catalog";
import archive from "./msit-archive.json";
import { msitPage, type MsitRecord } from "./msit-page";
import { formOf, stageOf } from "./feed";

const saved = archive as MsitRecord[];
const latestPages = 5;
const provider = "과학기술정보통신부";

export function fromMsit([number, posted, name, department]: MsitRecord): Program {
  return {
    id: 800_000_000 + number, name, host: provider, agency: "", contact: "",
    region: "전국", district: "", stage: stageOf(name), form: formOf(name, name),
    period: "원문에서 확인", source: provider + " 사업공고", target: "공고문 확인",
    benefit: posted + " 게시" + (department ? " · " + department : "") + ". 지원 대상과 접수 기간은 공고문을 확인해 주세요.",
    msit: { number, posted, department },
    url: "https://www.msit.go.kr/bbs/view.do?sCode=user&mId=311&mPid=121&bbsSeqNo=100&nttSeqNo=" + number,
  };
}

async function range(start: number, last: number, total: number, signal: AbortSignal) {
  const rows: MsitRecord[] = [];
  for (let page = start; page <= last; page += 4) {
    const numbers = Array.from({ length: Math.min(4, last - page + 1) }, (_, i) => page + i);
    const results = await Promise.all(numbers.map(n => msitPage(n, signal)));
    for (const result of results) {
      if (result.total !== total) throw Error("MSIT listing changed");
      rows.push(...result.records);
    }
  }
  return rows;
}

export async function collectMsit() {
  const signal = AbortSignal.timeout(12000);
  const { records, total } = await msitPage(1, signal);
  const last = Math.min(latestPages, Math.ceil(total / 10));
  records.push(...await range(2, last, total, signal));
  if (new Set(records.map(row => row[0])).size !== records.length) throw Error("MSIT pages overlap");
  return { records, total, at: Date.now() };
}

const latest = unstable_cache(collectMsit, ["msit-current-v1"], { revalidate: 3600 });

export async function msitRecent() {
  if (!process.env.KSTARTUP_API_KEY) return [];
  const live = await latest().catch(() => null);
  return (live?.records ?? saved.slice(0, latestPages * 10)).map(fromMsit);
}

// 첫 수집일 이후 50건을 넘어선 공고는 누락되지 않도록 중간 페이지도 이어서 읽는다.
// 신규 게시로 페이지 위치가 달라지면 캐시를 구분한다.
const between = unstable_cache(async (total: number, firstNumber: number) => {
  if (!firstNumber) throw Error("Missing MSIT anchor");
  const rows: MsitRecord[] = [];
  const signal = AbortSignal.timeout(45000);
  const limit = Math.ceil(total / 10);
  for (let p = latestPages + 1; p <= limit; p += 4) {
    const block = await range(p, Math.min(limit, p + 3), total, signal);
    rows.push(...block);
    if (block.some(r => r[1] < saved[0][1])) break;
  }
  return rows;
}, ["msit-since-20261231-v1"], { revalidate: 86400 });

export function mergeMsit(records: MsitRecord[], history: MsitRecord[]) {
  const byNumber = new Map(records.map(r => [r[0], r]));
  const cutoff = records.at(-1)?.[1];
  for (const row of history) {
    if ((!cutoff || row[1] <= cutoff) && !byNumber.has(row[0])) byNumber.set(row[0], row);
  }
  return [...byNumber.values()].sort((a, b) => b[1].localeCompare(a[1]));
}

export async function msitFeed() {
  const live = process.env.KSTARTUP_API_KEY ? await latest().catch(() => null) : null;
  if (!live) return { records: saved, at: null, complete: false };
  const older = live.records.length < live.total && live.records.at(-1)![1] >= saved[0][1]
    ? await between(live.total, live.records[0][0]).catch(() => null) : [];
  const records = mergeMsit([...live.records, ...(older ?? [])], live.total <= live.records.length ? [] : saved);
  return { records, at: live.at, complete: !!older };
}
