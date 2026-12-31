import type { GrantHighlights } from "./grant-highlights";
import type { Program } from "@/app/support/catalog";
import { foundersOf } from "./founders";

/**
 * 정부지원사업 자동 갱신: 기업마당·K-Startup 공고를 지원사업 목록 형식으로 바꾸고,
 * 기본 목록과 겹치면 기존 관심·일정의 공고 번호를 유지하며 내용을 갱신한다.
 * 이 파일은 바깥 통신 없이 바꾸기만 한다 (테스트 가능).
 */

/** 자동 수집한 공고: 마지막으로 본 날(YYYYMMDD)을 함께 둔다 */
export type FeedProgram = Program & {
  seen?: string;
  pendingSince?: string;
  documents?: { digest: string; checked: string };
  attachmentKey?: string;
  highlights?: GrantHighlights;
};

const BIZINFO_ID = 100_000_000;
const KSTARTUP_ID = 200_000_000;
const REGIONS = ["서울", "부산", "대구", "인천", "광주", "대전", "울산", "세종", "경기", "강원",
  "충북", "충남", "전북", "전남", "경북", "경남", "제주"];
const FORMS: Record<string, string> = {
  금융: "정책자금·보증", 기술: "R&D", 인력: "인력양성", 수출: "글로벌진출",
  내수: "마케팅·판로", 창업: "사업화패키지", 경영: "멘토링·교육", 기타: "기타",
};

type Raw = Record<string, unknown>;
const text = (v: unknown) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "")
  .replace(/<\/?(?:p|div|br|li|ul|ol|tr|td|h\d)\b[^>]*>/gi, " ").replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<")
  .replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&apos;/g, "'").replace(/&#(\d{2,5});/g, (_, n) => String.fromCharCode(+n)).replace(/\s+/g, " ").trim();
const pick = (raw: Raw, ...keys: string[]) => keys.map(k => text(raw[k])).find(Boolean) ?? "";
const clip = (v: string, max: number) => (v.length > max ? v.slice(0, max - 1) + "…" : v);

/** 같은 공고인지 알아보는 열쇠 (공고 주소의 공고번호) */
export function sourceKey(url: string) {
  const biz = url.match(/pblancId=PBLN_0*(\d+)/) ?? url.match(/^https:\/\/www\.sbiz24\.kr\/#\/extldPbanc\/PBLN_0*(\d+)$/);
  if (biz) return "bizinfo:" + biz[1];
  const ks = url.match(/pbancSn=(\d+)/);
  if (ks) return "kstartup:" + ks[1];
  const publicId=url.match(/^https?:\/\/(?:www\.)?(wbiz\.or\.kr|kovwa\.or\.kr|debc\.or\.kr|seis\.or\.kr)\/[^#]*?[?&](nttId|idx|itgrdAplyPbancSn|fncPbofrSn)=(\d+)(?:&|#|$)/);
  return publicId ? publicId.slice(1).join(":") : "";
}

/** "20260105 ~ 20260130", "2026-01-05 ~ 2026-01-30" → 시작·마감 분 단위 */
export function periodOf(raw: string) {
  const m = raw.match(/(\d{4})[.-]?(\d{2})[.-]?(\d{2})\s*~\s*(\d{4})[.-]?(\d{2})[.-]?(\d{2})/);
  if (!m) return { period: raw || "일정 확인" };
  const [, y1, m1, d1, y2, m2, d2] = m;
  const start = y1 + m1 + d1, end = y2 + m2 + d2;
  if (start > end) return { period: raw };
  return { period: `${y1}.${m1}.${d1} ~ ${y2}.${m2}.${d2}`, start: start + "0000", end: end + "2359" };
}

/** 지원대상·공고명 문구로 창업 단계를 고른다 (원장님 목록과 같은 이름) */
export function stageOf(words: string) {
  const s = words.replace(/\s/g, "");
  const found = [
    /예비창업|창업예정|예비창업자/.test(s) && "예비",
    /초기|창업3년이내|3년이내|3년미만|업력3년/.test(s) && "초기",
    /도약|창업3년초과|3년이상|7년이내|7년미만|업력7년|성장단계|스케일업/.test(s) && "도약",
    /재창업|재도전|재기/.test(s) && "재도전",
  ].filter(Boolean);
  return found.length ? found.join(" · ") : "공통·전단계";
}

function regionOf(tags: string, host: string) {
  const list = tags.split(",").map(t => t.trim()).map(t => (t === "전남광주" ? "전남" : t));
  const regions = [...new Set(list.filter(t => REGIONS.includes(t)))];
  if (regions.length === 1) return regions[0];
  if (regions.length > 1) return "전국";
  return REGIONS.find(r => host.startsWith(r)) ?? "전국";
}

function districtOf(host: string) {
  const m = host.match(/^\S+\s+(\S+?[시군구])(?:청)?(?:$|\s|\/)/);
  return m ? m[1] : "";
}

/** K-Startup 지원 분야 (가운뎃점 모양이 여럿이라 낱말로 찾는다) */
const FIELDS: [RegExp, string][] = [[/융자|보증|금융/, "정책자금·보증"], [/판로/, "마케팅·판로"], [/R&D|기술개발/i, "R&D"], [/글로벌|해외/, "글로벌진출"], [/인력/, "인력양성"],
  [/시설|공간|보육/, "보육·입주공간"], [/행사|네트워크/, "행사·네트워크"], [/멘토링|컨설팅|교육/, "멘토링·교육"], [/사업화/, "사업화패키지"]];

const fieldOf = (category: string) => FIELDS.find(([word]) => word.test(category))?.[1];

export function formOf(category: string, name: string) {
  const s = name.replace(/\s/g, "");
  if (/입주|보육센터|창업공간|사무공간/.test(s)) return "보육·입주공간";
  if (/박람회|전시회|데모데이|네트워킹|경진대회|페스티벌/.test(s)) return "행사·네트워크";
  if (/특허|지식재산|(?<![A-Z])IP(?![A-Z])/.test(s)) return "IP·특허";
  if (/교육|아카데미|멘토링|컨설팅/.test(s)) return "멘토링·교육";
  return FORMS[category] ?? fieldOf(category) ?? "기타";
}

/** 기업마당 응답(dataType=json): { jsonArray: [...] } 또는 { jsonArray: { item: [...] } } */
export function bizinfoItems(data: unknown): Raw[] {
  const root = (data ?? {}) as Raw;
  const list = (root.jsonArray ?? root.item ?? data) as unknown;
  const inner = Array.isArray(list) ? list : (list as Raw | null)?.item;
  return (Array.isArray(inner) ? inner : inner ? [inner] : []).filter((x): x is Raw => !!x && typeof x === "object");
}

export function fromBizinfo(raw: Raw, day: string): FeedProgram | null {
  const name = pick(raw, "pblancNm", "title");
  let url = pick(raw, "pblancUrl", "link");
  if (url.startsWith("/")) url = "https://www.bizinfo.go.kr" + url;
  const no = (pick(raw, "pblancId", "seq").match(/(\d+)$/) ?? [])[1] ?? (sourceKey(url).split(":")[1] ?? "");
  if (!name || !no || !/^https?:\/\//.test(url)) return null;
  const host = pick(raw, "jrsdInsttNm", "author");
  const target = pick(raw, "trgetNm");
  const benefit = clip(pick(raw, "bsnsSumryCn", "description"), 5000);
  return {
    id: BIZINFO_ID + Number(no), attachmentKey: "bizinfo:" + Number(no), name: clip(name, 200),
    region: regionOf(pick(raw, "hashTags"), host), district: districtOf(host),
    stage: stageOf([target, name, benefit].join(" ")),
    form: formOf(pick(raw, "pldirSportRealmLclasCodeNm", "lcategory"), name),
    host, agency: pick(raw, "excInsttNm"), contact: clip(pick(raw, "refrncNm"), 200),
    target: clip(target, 1200), benefit, url,
    source: "기업마당 (자동 수집 " + day.slice(0, 4) + "-" + day.slice(4, 6) + "-" + day.slice(6) + ")",
    ...periodOf(pick(raw, "reqstBeginEndDe", "reqstDt")), seen: day,
  };
}

/**
 * K-Startup(공공데이터포털) 응답 한 쪽: { data: [...] } 또는 { data: { item: [...] } }.
 * 오류 응답은 정상 코드로 올 때도 있다. 빈 목록으로 넘기지 않고 알린다.
 */
export function kstartupPage(data: unknown): { items: Raw[]; total: number } {
  const root = (data ?? {}) as Raw;
  const list = Array.isArray(root.data) ? root.data : (root.data as Raw | null | undefined)?.item;
  const items = (Array.isArray(list) ? list : list ? [list] : []).filter((x): x is Raw => !!x && typeof x === "object");
  if (!items.length && root.matchCount === undefined && root.totalCount === undefined) {
    const header = (root.OpenAPI_ServiceResponse as Raw | undefined)?.cmmMsgHeader as Raw | undefined;
    throw Error(pick(header ?? {}, "returnAuthMsg", "errMsg") || pick(root, "msg", "message") || "응답 형식 확인 필요");
  }
  return { items, total: Number(root.matchCount ?? root.totalCount ?? Infinity) };
}

const LONG: Record<string, string> = { 충청북: "충북", 충청남: "충남", 전라북: "전북", 전라남: "전남", 경상북: "경북", 경상남: "경남" };
export function areaOf(raw: string) {
  const found = new Set(raw.replace(/전남광주|광주전남/g, "광주,전남").split(/[,·\s]+/)
    .map(r => r.replace(/(?:통합)?특별자치도|특별자치시|통합특별시|광역시|특별시|도$/, "")).map(r => LONG[r] ?? r).filter(r => REGIONS.includes(r)));
  if (found.size === 2 && found.has("광주") && found.has("전남")) return "광주 · 전남";
  return found.size === 1 ? [...found][0] : "전국";
}

/** 창업 기간("예비창업자,1년미만,…,7년미만")은 신청할 수 있는 구간을 모두 적은 것이다 */
function yearsOf(raw: string) {
  const s = raw.replace(/\s/g, "");
  return [/예비/.test(s) && "예비", /(?<!\d)[123]년미만/.test(s) && "초기", /(?<!\d)(?:5|7|10)년미만/.test(s) && "도약"].filter(Boolean) as string[];
}

/** 주관기관 칸에 기관 이름이 아니라 유형만 적힌 공고가 있다 */
const KIND = /^(?:공공기관|민간|민간기관|교육기관|지자체|지방자치단체|정부부처|중앙부처|공기업|기타|해당없음)$/;

/** 기관 칸에 공고를 낸 사람의 직함이 적히기도 한다: 광진구청장 → 광진구청 */
function officeOf(raw: string) {
  if (/^Minister of SMEs/i.test(raw)) return "중소벤처기업부";
  return raw.replace(/\s*사무총장$|\s+총장$/, "").replace(/(부|처|청|원|센터|재단|공사|공단|사업단|협회)\s*장관?$/, "$1").trim();
}

/**
 * K-Startup의 "민간"은 공고를 맡아 운영하는 곳의 유형이라 "광진구청"에도 붙는다.
 * 기관 이름이 관공서, 공공기관, 대학이면 민간으로 적지 않는다. 이름만으로 모르는 센터도 적지 않는다.
 */
const isPrivate = (host: string) => /주식회사|㈜|\([주사]\)/.test(host) ||
  !/(?:[가-힣](?:부|처|청|시|군|구|도)|의회|공사|공단|진흥원|대학|대학교|협력재단|센터)$|[가-힣](?:시|군|구)\s/.test(host);

/** 0220391686 → 02-2039-1686 */
const phoneOf = (raw: string) => /^0\d{8,10}$/.test(raw) ? raw.replace(/^(02|0\d{2})(\d{3,4})(\d{4})$/, "$1-$2-$3") : /^1\d{7}$/.test(raw) ? raw.slice(0, 4) + "-" + raw.slice(4) : raw;

/** 창업자가 신청하는 사업이 아닌 것: 사업을 맡을 기관을 뽑는 공고, 여러 사업을 묶은 통합공고 */
const NOT_FOR_FOUNDERS = /(?:주관|운영|협업|멘토|수행|전담)기관(?:\([^)]*\))?\s*(?:추가\s*)?모집|운영사(?:\([^)]*\))?\s*모집|운영\s*제안\s*모집|창업지원사업\s*통합공고/;

/** K-Startup 공고. 상세 주소는 응답에 적힌 것을 쓰지 않고 공고 번호로 만든다. */
export function fromKstartup(raw: Raw, day: string): FeedProgram | null {
  const name = pick(raw, "biz_pbanc_nm", "intg_pbanc_biz_nm");
  const no = pick(raw, "pbanc_sn").replace(/\D/g, "");
  if (!name || !Number(no) || NOT_FOR_FOUNDERS.test(name)) return null;
  const org = officeOf(pick(raw, "pbanc_ntrp_nm")), named = officeOf(pick(raw, "sprv_inst").replace(KIND, ""));
  const host = named || org;
  const except = pick(raw, "aply_excl_trgt_ctnt");
  const target = [pick(raw, "aply_trgt_ctnt", "aply_trgt"), except && "제외 대상: " + except].filter(Boolean).join(" / ");
  const benefit = [...new Set([pick(raw, "support_ctnt"), pick(raw, "pbanc_ctnt")].filter(Boolean))].join(" / ");
  const start = pick(raw, "pbanc_rcpt_bgng_dt"), end = pick(raw, "pbanc_rcpt_end_dt");
  const listed = yearsOf(pick(raw, "biz_enyy")), years = listed.length ? foundersOf(listed, target) : [], official = pick(raw, "supt_biz_clsfc").replace(/[ㆍ・]/g, "·"), field = fieldOf(official);
  if (years.length && /재창업|재도전/.test(name)) years.push("재도전");
  return {
    id: KSTARTUP_ID + Number(no), attachmentKey: "kstartup:" + Number(no), name: clip(name, 200),
    region: areaOf(pick(raw, "supt_regin")), district: "",
    stage: years.join(" · ") || (listed.length ? "공통·전단계" : "") || stageOf([pick(raw, "aply_trgt_ctnt", "aply_trgt"), name].join(" ")),
    // 공식 분류를 그대로 따르고, 비어 있을 때만 이름에서 읽는다.
    form: field ?? formOf(official, name), ...(field && { official }), ...(/^민간/.test(pick(raw, "sprv_inst")) && isPrivate(host) && { by: "민간" as const }),
    // 공고를 낸 기관이 주관기관과 다를 때만 운영사로 적는다. 담당 부서는 문의처다.
    host, agency: org && org !== host ? org : "",
    contact: clip([pick(raw, "biz_prch_dprt_nm"), phoneOf(pick(raw, "prch_cnpl_no"))].filter(Boolean).join(" "), 200),
    target: clip(target, 1200), benefit: clip(benefit, 5000),
    url: "https://www.k-startup.go.kr/web/contents/bizpbanc-ongoing.do?schM=view&pbancSn=" + Number(no),
    source: "K-Startup (자동 수집 " + day.slice(0, 4) + "-" + day.slice(4, 6) + "-" + day.slice(6) + ")",
    ...periodOf(start && end ? start + " ~ " + end : ""), seen: day,
  };
}

const daysBefore = (day: string, days: number) => {
  const d = new Date(Date.UTC(+day.slice(0, 4), +day.slice(4, 6) - 1, +day.slice(6, 8)) - days * 86_400_000);
  return d.toISOString().slice(0, 10).replace(/-/g, "");
};

// 수집일, 연락처, 추적용 URL 변경은 요약에 영향을 주지 않는다.
function sameNotice(a: Program, b: Program) {
  return a.name === b.name && a.benefit === b.benefit && a.target === b.target &&
    a.region === b.region && a.district === b.district && a.form === b.form && a.official === b.official &&
    a.period === b.period && a.start === b.start && a.end === b.end;
}

function masterIndex(master: Program[]) {
  const index = new Map<string, Program>();
  for (const p of master) {
    const key = sourceKey(p.url);
    if (key) index.set(key, p);
  }
  return index;
}

export function mergeFeed(previous: FeedProgram[], fresh: FeedProgram[], master: Program[], day: string, max = 5000) {
  const base = masterIndex(master);
  const byId = new Map(previous.map(p => [p.id, p]));
  for (const row of fresh) {
    const original = base.get(row.attachmentKey || sourceKey(row.url));
    const p = original ? { ...row, id: original.id } : { ...row };
    const old = byId.get(p.id);
    // 변경된 공고에 예전 금액이나 자격을 남기지 않는다.
    delete p.highlights;
    delete p.pendingSince;
    p.documents = old?.documents;
    if (old && sameNotice(old, p)) {
      p.highlights = old.highlights;
      p.pendingSince = old.pendingSince;
    } else if (!original || !sameNotice(original, p)) {
      p.pendingSince = day;
    }
    byId.set(p.id, p);
  }
  const endCut = daysBefore(day, 60), seenCut = daysBefore(day, 30);
  return [...byId.values()]
    .filter(p => (p.end ? p.end.slice(0, 8) >= endCut : (p.seen ?? day) >= seenCut))
    .sort((a, b) => (b.seen ?? "").localeCompare(a.seen ?? "") || b.id - a.id)
    .slice(0, max);
}

/** 다른 곳에 올라온 같은 공고: 이름, 마감일, 지역이 모두 같을 때만. 하나라도 다르면 따로 둔다. */
const twinOf = (p: Program) => p.end
  ? [p.name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "").replace(/(?:모집)?(?:공고|안내)$|모집$/, ""), p.end.slice(0, 8), p.region].join("|") : "";

/** 새 공고는 추가하고 변경 공고는 같은 위치에 한 번만 표시한다. */
export function catalogOf(master: Program[], feed: FeedProgram[]): FeedProgram[] {
  const base = masterIndex(master);
  // 기업마당에서 직접 받은 공고는 상세 안내와 기존 관심 목록 번호를 보존한다.
  const direct = new Set(feed.filter(p => !p.semas).map(p => p.attachmentKey || sourceKey(p.url)).filter(Boolean));
  const rows = new Map<number, FeedProgram>(master.map(p => [p.id, p]));
  const twins = new Set(master.map(twinOf));
  twins.delete("");
  for (const p of feed) {
    const key = p.attachmentKey || sourceKey(p.url);
    const original = base.get(key);
    if (p.semas?.board === "extldPbanc" && direct.has(key)) continue;
    const notice = { ...p };
    delete notice.pendingSince;
    delete notice.documents;
    delete notice.seen;
    if (!original) {
      const twin = twinOf(p);
      if (twins.has(twin)) continue;
      // 소진공은 공고명과 마감일이 같아도 모집 유형별로 일련번호를 따로 발급한다.
      if (twin && !p.semas && !p.fanfan) twins.add(twin);
      rows.set(p.id, notice);
      continue;
    }
    // 날짜만 제공하는 API로 인해 원문에 있던 시각이 자정으로 바뀌지 않도록 한다.
    const sameDay = (a?: string, b?: string) => a && a.slice(0, 8) === b?.slice(0, 8);
    const start = sameDay(original.start, p.start) ? original.start : p.start ?? original.start;
    const end = sameDay(original.end, p.end) ? original.end : p.end ?? original.end;
    rows.set(original.id, {
      ...notice, id: original.id, start, end,
      ...(p.semas?.board === "extldPbanc" && { benefit: original.benefit || notice.benefit, form: original.form || notice.form }),
      period: start === original.start && end === original.end ? original.period : p.period,
      agency: p.agency || original.agency, host: p.host || original.host,
      district: p.district || original.district, series: original.series, seat: original.seat, contact: p.contact || original.contact,
    });
  }
  return [...rows.values()];
}
