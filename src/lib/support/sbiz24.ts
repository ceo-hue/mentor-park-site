import "server-only";
import { unstable_cache } from "next/cache";
import { areaOf, formOf, periodOf, stageOf } from "./feed";
import { locationOf, semasNotices, type SemasNotice } from "./semas";

export const boards = ["pbanc", "lcgPbanc", "extldPbanc"] as const;
type Board = typeof boards[number];
const labels = { pbanc: "소진공", lcgPbanc: "지방정부", extldPbanc: "유관기관" };
const origin = "https://www.sbiz24.kr";
const targets: Record<string, string> = {
  "101": "소상공인", "102": "전통시장", "103": "위탁기관", "106": "컨설턴트",
  "109": "예비창업자", "110": "수행기관", "112": "회계법인", "113": "소상공인/예비창업자",
  "117": "(소공인)재화/서비스 공급업체", "121": "점포철거", "122": "강사",
};

type Range = { from?: string; to?: string };
type Row = {
  pbancSn?: number; pbancNm?: string; rcrtTypeCd?: string; rcrtTypeCdNm?: string;
  pbancRgn?: string; bizPd?: Range; rcptPd?: Range; aplyPsbltySe?: string;
  pbancId?: string; linkPbancNm?: string; sprtTrgtNm?: string; jrsdInstNm?: string;
  applyPd?: Range; aplyPdEndKornNm?: string; sprtFldLclsfNm?: string;
  linkRegDt?: string;
};

function datesOf(row: Row, external: boolean) {
  if (external) {
    const range = row.applyPd;
    return periodOf(range?.from && range.to ? range.from + " ~ " + range.to : row.aplyPdEndKornNm?.trim() || "");
  }
  const { from, to } = row.rcptPd ?? {};
  const valid = (v?: string) => v && /^\d{4}-\d\d-\d\d ([01]\d|2[0-3]):[0-5]\d$/.test(v);
  if (!from || !to || !valid(from) || !valid(to) || from > to) return { period: "기간 확인 필요" };
  return { start: from.replace(/\D/g, ""), end: to.replace(/\D/g, ""), period: from + " ~ " + to };
}

// 외부 공고에는 기업마당의 PBLN_ 번호와 숫자만 있는 타 기관 번호가 섞여 있다.
export function fromSbiz24(board: Board, row: Row): SemasNotice {
  const external = board === "extldPbanc";
  const local = board === "lcgPbanc";
  const key = external ? row.pbancId : String(row.pbancSn);
  const name = (external ? row.linkPbancNm : row.pbancNm)?.trim();
  if (!name || !key || !(external ? /^(?:PBLN_)?\d+$/ : /^\d+$/).test(key)) throw Error("Invalid notice");
  const serial = Number(key.replace(/^PBLN_/, ""));
  if (!Number.isSafeInteger(serial) || serial < 1 || serial >= 100_000_000) throw Error("Invalid notice id");
  const offset = external ? (key.startsWith("PBLN_") ? 500_000_000 : 600_000_000) : local ? 400_000_000 : 300_000_000;
  const dates = datesOf(row, external);
  const target = (external ? row.sprtTrgtNm : row.rcrtTypeCdNm || targets[row.rcrtTypeCd ?? ""])?.trim() || "공고문 확인";
  const host = external ? row.jrsdInstNm?.trim() || "" : local ? row.pbancRgn?.trim() || "" : "소상공인시장진흥공단";
  const area = external ? name.match(/^\[([^\]]+)\]/)?.[1] || host : host;
  const place = !local && !external ? locationOf(name) : {
    region: areaOf(area), district: local ? host.split(/\s+/)[1] || "" : "",
  };
  const flag = external ? undefined : row.aplyPsbltySe;
  const application = flag === "Y" || flag === "N" || flag === "EX" ? flag : undefined;
  const registered = external && row.linkRegDt ? Date.parse(row.linkRegDt) : NaN;
  return {
    id: offset + serial, name, ...place, target, host, agency: "", contact: "",
    stage: stageOf(target + " " + name), form: formOf(row.sprtFldLclsfNm || "", name),
    url: origin + "/#/" + board + "/" + key, source: "소상공인24 · " + labels[board],
    benefit: (target === "공고문 확인" ? "" : "모집 대상은 " + target + "입니다. ") + "지원 조건과 신청 방법은 소상공인24 원문에서 확인해 주세요.",
    semas: {
      board, serial, businessStart: row.bizPd?.from || "", receptionYear: dates.start?.slice(0, 4) || "",
      ...(Number.isFinite(registered) && { listed: new Date(registered + 9 * 3600000).toISOString().slice(0, 10).replace(/-/g, "") }),
      ...(external && { externalId: key }), ...(application && { application }),
    },
    ...dates,
  };
}

export async function collectSbiz24(board: Board) {
  const external = board === "extldPbanc";
  const path = external ? "/api/exltdPbanc" : "/api/pbanc/sbiz24PbancList";
  const signal = AbortSignal.timeout(15000);
  const size = 200;
  const notices = new Map<number, SemasNotice>();
  let total: number | undefined;
  for (let page = 0; page < 50; page++) {
    const response = await fetch(origin + path, {
      method: "POST", cache: "no-store", signal,
      headers: { Accept: "application/json", "Content-Type": "application/json", "Origin-Method": "GET" },
      body: JSON.stringify({
        sortModel: external ? [{ colId: "linkRegDt", sort: "desc" }] : [],
        search: board === "lcgPbanc" ? { bizMngSeCd: "02" } : {},
        paging: true, startRow: page * size, endRow: (page + 1) * size,
      }),
    });
    if (!response.ok) throw Error("SBIZ24 HTTP " + response.status);
    const data = (await response.json())?.data?.default;
    const meta = data?.page;
    if (!Array.isArray(data?.list) || !data.list.length || meta?.number !== page ||
        !Number.isSafeInteger(meta.totalElements) || (total !== undefined && total !== meta.totalElements)) break;
    total = meta.totalElements;
    for (const row of data.list) {
      const p = fromSbiz24(board, row);
      notices.set(p.id, p);
    }
    if (meta.last && notices.size === total) return { board, at: Date.now(), notices: [...notices.values()] };
    if (meta.last || notices.size !== (page + 1) * size) break;
  }
  throw Error("Incomplete SBIZ24 " + board);
}

// 게시판별로 완전한 응답만 저장한다. 갱신 오류가 나면 Next가 마지막 성공본을 유지한다.
const cachedBoard = unstable_cache(collectSbiz24, ["sbiz24-v1"], { revalidate: 3600 });

export async function readBoards() {
  return Promise.all(boards.map(async board => {
    const result = await cachedBoard(board).catch(() => null);
    return { board, label: labels[board], at: result?.at ?? null, notices: result?.notices ?? [] };
  }));
}

export function mergeNotices(archive: SemasNotice[], live: SemasNotice[]) {
  const rows = new Map(archive.map(p => [p.id, p]));
  for (const p of live) rows.set(p.id, p);
  const order = (p: SemasNotice) => p.semas.listed || p.start?.slice(0, 8) || "";
  return [...rows.values()].sort((a, b) => order(b).localeCompare(order(a)) || b.id - a.id);
}

export async function smallBusinessFeed() {
  const [archive, sources] = await Promise.all([
    process.env.KSTARTUP_API_KEY ? semasNotices().catch(() => null) : null,
    readBoards(),
  ]);
  const notices = mergeNotices(archive ?? [], sources.flatMap(s => s.notices));
  return { notices, sources, archiveCount: archive?.length ?? 0 };
}
