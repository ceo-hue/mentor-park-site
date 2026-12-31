import "server-only";
import { unstable_cache } from "next/cache";
import type { Program } from "@/app/support/catalog";
import { areaOf, formOf, periodOf, stageOf } from "./feed";

const portal = "https://fanfandaero.kr/portal/v2/";
const api = "https://api.odcloud.kr/api/15162294/v1/uddi:fd4d578d-0a6f-4866-a519-c6d8f375fe97";
export type FanfanNotice = Program & { fanfan: NonNullable<Program["fanfan"]> };

type ApiRow = {
  공개여부: string; 지원사업코드: number; 지원사업명: string; 모집시작일: string; 모집종료일: string;
  "지원사업 대상"?: string; "지원사업 유형"?: string; 지역?: string; 운영기관?: string; 사업목적?: string;
};
type BoardRow = {
  sprtBizCd: string; sprtBizNm: string; sprtBizTrgtNm?: string; sprtBizTyNm?: string;
  sprtBizCtpvNm?: string; operInstNm?: string; sprtBizPurpDc?: string;
  rcritBgngYmd: string; rcritEndYmd: string; rcritBgngTime?: string; rcritEndTime?: string;
  rcritEndChk?: string; rcritRlsYn?: string; aplyPsblYn?: string; aplyDdlnYn?: string;
  operationYn?: string; postManagementYn?: string;
};

function identity(code: string, title: string) {
  const name = title?.trim();
  // 관심 목록은 최대 10자리 ID를 사용한다. 사업코드의 연도와 순번을 그대로 구분한다.
  if (!name || !/^20[1-4]\d{9}$/.test(code)) throw Error("Invalid Fanfan notice");
  return { name, id: 6_000_000_000 + (Number(code) - 201_000_000_000), url: portal + "preSprtBizPbancDetail.do?sprtBizCd=" + code };
}

function fields(name: string, type: string, target: string, area?: string) {
  const category = type.replace(/[·∙ㆍ]/g, "");
  const form = /유통|판로|홍보|마케팅/.test(category) ? "마케팅·판로" : formOf(category, name);
  return { form, target, stage: stageOf(name + " " + target), district: "", region: areaOf(area === "서울시" ? "서울" : area || name.match(/ in (부산|대구|인천|광주|대전|울산|세종|강원|전주|제주)\)/)?.[1] || "") };
}

export function fromFanfanApi(row: ApiRow): FanfanNotice | null {
  if (row.공개여부 !== "공개함") return null;
  const code = String(row.지원사업코드);
  const base = identity(code, row.지원사업명);
  const type = row["지원사업 유형"] || "기타";
  return {
    ...base, ...fields(base.name, type, row["지원사업 대상"] || "공고문 확인", row.지역),
    ...periodOf(row.모집시작일 + " ~ " + row.모집종료일),
    host: row.운영기관 || "한국중소벤처기업유통원", agency: "", contact: "",
    benefit: row.사업목적?.trim() || "사업 내용은 판판대로 공고에서 확인해 주세요.",
    source: "판판대로 지원사업 안내 (2026. 8. 24. 기준)", fanfan: { code, type, state: "archive" },
  };
}

function livePeriod(row: BoardRow) {
  const from = row.rcritBgngYmd, to = row.rcritEndYmd;
  const clock = (time?: string) => time?.match(/^((?:[01]\d|2[0-3]):[0-5]\d)(?::\d\d)?$/)?.[1];
  const stamp = (d: string, time?: string) => d.replace(/^(\d{4})(\d\d)(\d\d)$/, "$1.$2.$3") + (time ? " " + time : "");
  const begin = clock(row.rcritBgngTime), finish = clock(row.rcritEndTime);
  if (!/^\d{8}$/.test(from)) return { period: "기간 확인 필요" };
  const start = from + (begin?.replace(":", "") || "0000");
  const label = stamp(from, begin) + " ~ ";
  if (row.rcritEndChk === "Y") return { start, period: label + "예산 소진 시까지" };
  const end = to + (finish?.replace(":", "") || "2359");
  if (!/^\d{8}$/.test(to) || start > end) return { period: "기간 확인 필요" };
  return { start, end, period: label + stamp(to, finish) };
}

export function fromFanfanBoard(row: BoardRow): FanfanNotice {
  const code = String(row.sprtBizCd);
  const base = identity(code, row.sprtBizNm);
  const type = row.sprtBizTyNm?.replace(/[·∙ㆍ]/g, "") || "기타";
  const target = row.sprtBizTrgtNm || "공고문 확인";
  const state = row.aplyDdlnYn === "Y" || row.operationYn === "Y" || row.postManagementYn === "Y" ? "closed"
    : row.rcritRlsYn === "Y" ? "upcoming" : row.aplyPsblYn === "Y" ? "open" : "check";
  return {
    ...base, ...fields(base.name, type, target, row.sprtBizCtpvNm), ...livePeriod(row),
    host: row.operInstNm || "", agency: "", contact: "",
    benefit: row.sprtBizPurpDc?.trim() || "",
    source: "판판대로 지원사업 공고", fanfan: { code, type, state },
  };
}

const archive = unstable_cache(async () => {
  const key = process.env.KSTARTUP_API_KEY?.trim();
  if (!key) throw Error("Missing portal key");
  const res = await fetch(api + "?perPage=1000&page=1", {
    headers: { Authorization: "Infuser " + decodeURIComponent(key) }, cache: "no-store", signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw Error("Fanfan API " + res.status);
  const { data, totalCount } = await res.json();
  if (!Array.isArray(data) || !data.length || data.length !== totalCount) throw Error("Incomplete Fanfan archive");
  // 공개 대상만 캐시와 검색에 넣는다.
  const notices = data.map(fromFanfanApi).filter((p): p is FanfanNotice => !!p);
  if (!notices.length) throw Error("Missing public records");
  return notices;
}, ["fanfan-15162294-20260824"], { revalidate: 86400 });

export async function collectFanfan() {
  const size = 100;
  const signal = AbortSignal.timeout(12000);
  const rows = new Map<string, FanfanNotice>();
  let total: number | undefined;
  for (let page = 1; page <= 50; page++) {
    const res = await fetch(portal + "selectSprtBizPbancList.do", {
      method: "POST", cache: "no-store", signal,
      headers: { Accept: "application/json", "X-Requested-With": "XMLHttpRequest" },
      body: new URLSearchParams({ pageIndex: String(page), pageUnit: String(size), searchOrder: "1", sortOrder: "" }),
    });
    if (!res.ok) throw Error("Fanfan board " + res.status);
    const { sprtBizApplList: list, sprtBizApplListTotCnt: count } = await res.json();
    if (!Array.isArray(list) || !/^\d+$/.test(String(count)) || (total !== undefined && total !== Number(count))) break;
    total = Number(count);
    for (const row of list) {
      const notice = fromFanfanBoard(row);
      rows.set(notice.fanfan.code, notice);
    }
    if (rows.size === total) return { at: Date.now(), notices: [...rows.values()] };
    if (rows.size !== page * size) break;
  }
  throw Error("Incomplete Fanfan board");
}

export const fanfanBoard = unstable_cache(collectFanfan, ["fanfan-public-v1"], { revalidate: 3600 });

export async function fanfanFeed() {
  const [past, live] = await Promise.all([
    process.env.KSTARTUP_API_KEY ? archive().catch(() => null) : null,
    fanfanBoard().catch(() => null),
  ]);
  const merged = new Map(past?.map(p => [p.fanfan.code, p]));
  for (const notice of live?.notices ?? []) {
    const old = merged.get(notice.fanfan.code);
    merged.set(notice.fanfan.code, {
      ...notice, benefit: notice.benefit || old?.benefit || "지원 내용과 신청 조건은 판판대로 원문에서 확인해 주세요.",
      host: notice.host || old?.host || "한국중소벤처기업유통원",
      region: notice.region === "전국" && old ? old.region : notice.region,
    });
  }
  const notices = [...merged.values()].sort((a, b) =>
    Number(a.fanfan.state === "archive") - Number(b.fanfan.state === "archive") ||
    (b.start ?? "").localeCompare(a.start ?? "") || b.id - a.id);
  return { notices, at: live?.at, count: live?.notices.length, archiveCount: past?.length };
}
