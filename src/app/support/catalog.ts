import { regionsOf } from "./region";
import type { Role } from "./relations";
import { stageTags, tagged, tagsOf, topicTags } from "./tags";

export { regionsOf };
export const savedKey = "onairplanet.support.saved.v1";

export type Program = {
  id: number;
  name: string;
  region: string;
  district: string;
  stage: string;
  form: string;
  host: string;
  agency: string;
  contact: string;
  target: string;
  benefit: string;
  period: string;
  url: string;
  source: string;
  msit?: { number: number; posted: string; department: string };
  kocca?: { code: string; number: string; category: string; posted: string; time: string };
  fanfan?: { code: string; type: string; state: "archive" | "open" | "closed" | "upcoming" | "check" };
  semas?: {
    serial: number; businessStart: string; receptionYear: string;
    board?: "pbanc" | "lcgPbanc" | "extldPbanc";
    externalId?: string;
    listed?: string;
    application?: "Y" | "N" | "EX";
  };
  /** K-Startup이 정한 지원 분야. 우리가 읽은 분류보다 먼저 따른다 */
  official?: string;
  /** 공공기관이 아닌 곳이 모집하는 공고 */
  by?: "민간";
  start?: string;
  end?: string;
  /** 해마다, 차수마다 다시 낸 같은 사업의 묶음 번호 (scripts/group-support.py) */
  series?: number;
  /** 운영기관의 자리 [시·도, 시·군·구, 기관]. 시·군·구 사업에는 없다 */
  seat?: string[];
  /** 주관기관과 운영사, 다른 이름 (relations.ts 가 붙인다) */
  role?: Role;
  also?: string[];
};

// Labels are discovery aids. The source's target text remains the eligibility reference.
export const topics = [
  { label: "사업화 자금", color: "#81caff", pattern: /사업화패키지|사업화자금|창업지원금|사업화비|창업자금/ },
  { label: "시제품·기술", color: "#60f5e3", pattern: /시제품|시금형|목업|기술개발|기술검증|기술사업화|연구개발|R&D|특허|지식재산|스마트공장|제품화/i },
  { label: "입주 공간", color: "#9aaaff", pattern: /입주공간|보육·입주|입주기업모집|사무공간|코워킹|임대료|임차료|창업공간/ },
  { label: "투자 유치", color: "#67ddff", pattern: /투자유치|투자연계|투자지원|직접투자|엔젤투자|투자상담|데모데이|IR피칭|IR경진|IR역량|투자펀드|액셀러레이팅/i },
  { label: "멘토링·교육", color: "#ba9eff", pattern: /멘토링|교육|컨설팅|전문가자문|아카데미|인력양성/ },
  { label: "마케팅·판로", color: "#65ecd0", pattern: /마케팅|판로|홍보|브랜딩|유통망|온라인판매|전시회|박람회/ },
  { label: "융자·보증", color: "#daabff", pattern: /융자|보증|대출|정책자금|이차보전|이자지원|저금리/ },
  { label: "해외 진출", color: "#8faeff", pattern: /글로벌|해외|수출|국제전시/ },
];

export const stages = ["예비창업", "초기창업", "도약", "재도전", "공통·전단계"];
export const statuses = ["접수 중", "접수 예정", "수시 공고", "일정 확인", "마감"] as const;
export const formatCount = (value: number) => value.toLocaleString("ko-KR");

export function koreaMinute() {
  return new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 16).replace(/\D/g, "");
}

/** 통합공고처럼 공고할 달만 알려진 사업의 첫 달 ("’27.2월 또는 3월" → "202702") */
export function noticeMonth(program: Program) {
  const found = (program.period || "").replace(/\s+/g, "").match(/[‘’'](\d{2})\.(\d{1,2})(?=[월~∼～])/);
  return found ? "20" + found[1] + found[2].padStart(2, "0") : "";
}

/** 마지막으로 나온 창업지원사업 통합공고의 해 */
const latestNotice = 2027;
/** 새 통합공고가 나온 뒤, 옛 통합공고의 사업에 아직 남은 모집이 있는지 */
function stillOpen(period: string, edition: number, minute: string) {
  if (Number(minute.slice(0, 4)) !== edition) return false;
  if (/상시|수시|연중/.test(period)) return true;
  if (/[‘’'](\d{2})/.test(period) && !new RegExp(`[‘’']${edition % 100}`).test(period)) return false;
  return Math.max(0, ...[...period.matchAll(/(\d{1,2})(?=월|[~∼～]\d{1,2}월)/g)].map(m => Number(m[1]))) >= Number(minute.slice(4, 6));
}

// 날짜가 정해진 공고를 우선한다. 상시 임차 등 혜택의 기간은 모집 기간이 아니다.
export function getStatus(program: Program, minute: string) {
  if (program.end && minute > program.end) return statuses[4];
  const fanfan = program.fanfan?.state;
  if (fanfan === "archive" || fanfan === "check") return statuses[3];
  if (fanfan === "closed") return statuses[4];
  if (fanfan === "upcoming") return statuses[1];
  if (program.semas?.application === "N") return statuses[4];
  if (program.semas?.application === "EX") return statuses[1];
  if (program.start && minute < program.start) return statuses[1];
  if (program.start && program.end) return statuses[0];

  const period = (program.period || "").replace(/\s+/g, "");
  const year = Number(minute.slice(0,4));
  const notice = Number(program.source?.match(/^(20\d{2})\s*통합공고/)?.[1]);
  if (notice < latestNotice && !stillOpen(period, notice, minute)) return statuses[4];
  // 전년도에 접수를 시작해도 판판대로가 현재 신청 가능으로 안내하는 예산 소진 공고가 있다.
  if (fanfan === "open" && program.start && /예산소진/.test(period)) return statuses[2];
  if (program.start && /소진/.test(period)) return year === Number(program.start.slice(0,4)) ? statuses[2] : statuses[4];
  if (!/상시|수시|연중/.test(period) || /(?:임차|이용|서비스)상시|접수마감|모집종료/.test(period)) {
    const month = noticeMonth(program);
    if (month > minute.slice(0,6)) return statuses[1];
    // 지난해 통합공고의 사업은 해가 바뀌면 끝난 것으로 본다. 올해 다시 하면 새 통합공고에 있다.
    return notice && notice < year ? statuses[4] : statuses[3];
  }
  const years = [...period.matchAll(/(?:20|[‘’'])(\d{2})(?=[.년~]|$)/g)].map(m=>2000+Number(m[1]));
  const edition = program.name.match(/(?:^|\D)(20\d{2})년/) ?? program.source?.match(/^(20\d{2})\s*통합공고/);
  if (years.length ? year < years[0] || year > years[years.length-1] : edition && year !== Number(edition[1])) return statuses[3];
  const months=period.match(/(\d{1,2})월[~∼～](\d{1,2})월/);
  if (months) {
    const month=Number(minute.slice(4,6));
    if (month<Number(months[1]) || month>Number(months[2])) return statuses[3];
  }
  return statuses[2];
}

/**
 * 날짜를 적었지만 공고에 상시나 수시로 모집한다고 밝힌 것. 날짜는 그대로 두고 함께 보인다.
 * "상시 상담", "상시 멘토링"처럼 혜택이 상시인 것은 모집이 아니다.
 */
export function openWord(p: Pick<Program, "name" | "target" | "benefit" | "start" | "end">) {
  if (!p.start || !p.end) return;
  const found = p.name.match(/[([](상시|수시)[)\]]/) ?? [p.name, p.target, p.benefit].join(" / ")
    .match(/(상시|수시)\s*모집|(?:신청|접수|모집)\s*(?:기한|기간)\s*:?\s*(상시|수시)/);
  return (found?.[1] ?? found?.[2]) as "상시" | "수시" | undefined;
}

/** "상시 · 12.31까지". 해가 다르면 해도 적는다 */
export function openUntil(word: string, end: string, minute: string) {
  return word + " · " + (end.slice(0, 4) === minute.slice(0, 4) ? "" : end.slice(2, 4) + ".") + end.slice(4, 6) + "." + end.slice(6, 8) + "까지";
}

/** 과기정통부 공고에는 접수 기간이 없다. 기업이 신청하는 새 공고만 "접수 기간 확인"으로 한 달 동안 보인다 */
function freshMsit({ msit, name }: Program, minute: string) {
  if (!msit || /선정\s*결과|결과\s*(?:공고|발표)|취소/.test(name) || !/창업|스타트업|벤처|기업|바우처|소상공인/.test(name)) return false;
  const day = (y: string, m: string, d: string) => Date.UTC(+y, +m - 1, +d) / 86400000, [y, m, d] = msit.posted.split("-");
  const age = day(minute.slice(0, 4), minute.slice(4, 6), minute.slice(6, 8)) - day(y, m, d);
  return age >= 0 && age <= 30;
}

export function inPlaza(program: Program, minute: string) {
  const status=getStatus(program,minute);
  return status==="접수 중" || status==="수시 공고" || freshMsit(program, minute);
}

const normalize = (value: string) => value.toLowerCase().replace(/[\s·ㆍ‧-]/g, "")
  .replaceAll("deeptech", "딥테크").replaceAll("startup", "스타트업");

export function indexCatalog(data: Program[]) {
  return data.map(p => {
    const text = (p.form + "|" + p.name + "|" + p.benefit).replace(/\s/g, "");
    const links = topics.flatMap((topic, i) => topic.pattern.test(text) ? [i] : []);
    return { ...p, links, tags: tagsOf({ ...p, links }) };
  });
}

export type IndexedProgram = ReturnType<typeof indexCatalog>[number];

export function bySchedule(data: IndexedProgram[], minute: string) {
  return data.map(p => ({ ...p, status: getStatus(p, minute) })).sort((a, b) => {
    const priority = statuses.indexOf(a.status) - statuses.indexOf(b.status);
    if (priority) return priority;
    if (a.status === "마감") return (b.end ?? "").localeCompare(a.end ?? "");
    if (a.status === "접수 예정") return (a.start ?? noticeMonth(a)).localeCompare(b.start ?? noticeMonth(b));
    return (a.end ?? "").localeCompare(b.end ?? "");
  });
}

export type Entry = ReturnType<typeof bySchedule>[number];

/** 공고가 나온 해 */
export function yearOf(p: Program) {
  const found = p.end?.slice(0, 4) ?? p.start?.slice(0, 4) ?? p.source?.match(/^(20\d{2})년?\s*(?:통합공고|\S+ )/)?.[1]
    ?? `${p.period} ${p.name}`.match(/(?:^|\D)(202\d)(?!\d)/)?.[1] ?? p.period?.match(/[‘’'](\d{2})/)?.[1];
  return Number(found?.length === 2 ? "20" + found : found) || 0;
}
type Dated = Program & { status: string };
const rank = (p: Dated) => statuses.indexOf(p.status as Entry["status"]);
/** 상태와 해가 같으면 0: 먼저 놓인 공고를 남긴다 */
const newest = (a: Dated, b: Dated) => rank(a) - rank(b) || yearOf(b) - yearOf(a);

/** 같은 사업의 공고가 여럿이면 지금 신청할 수 있는 공고, 그다음은 가장 새 공고 하나만 남긴다 */
export function foldSeries<T extends Dated>(entries: T[]): T[] {
  const best = new Map<number, T>();
  for (const p of entries) {
    const kept = p.series && best.get(p.series);
    if (p.series && (!kept || newest(p, kept) < 0)) best.set(p.series, p);
  }
  const done = new Set<number>();
  return entries.flatMap(p => {
    if (!p.series) return [p];
    if (done.has(p.series)) return [];
    done.add(p.series);
    return [best.get(p.series)!];
  });
}

/** 통합공고가 미리 알린 모집 달 YYYYMM */
function announced(p: Program) {
  const edition = p.source?.match(/^(20\d{2})\s*통합공고/)?.[1];
  const found = !p.end && edition && p.period.match(/^\s*(?:[‘’'](\d{2})\.?\s*)?(\d{1,2})월/);
  return found ? (found[1] ? "20" + found[1] : edition) + found[2].padStart(2, "0") : "";
}
/** 한 사업이 지금까지 낸 공고 (새 공고부터). 통합공고의 예고와 같은 달의 본 공고가 있으면 본 공고만 남긴다 */
export function historyOf(entry: Entry, entries: Entry[]) {
  if (!entry.series) return [];
  const all = entries.filter(p => p.series === entry.series);
  const months = new Set(all.flatMap(p => p.start?.slice(0, 6) ?? []));
  return all.filter(p => p.id === entry.id || !months.has(announced(p))).sort((a, b) => yearOf(b) - yearOf(a) || newest(a, b));
}

export type SearchIntent = {
  region: string;
  district: string;
  stage: string;
  status: string;
  topic: string;
  keywords: string[];
};

export const initial = {
  query: "", region: "", district: "", stage: "", status: "",
  includeWider: true, savedOnly: false, topics: [] as number[],
  tags: [] as string[],
  keywords: [] as string[],
  recommended: false,
  /** 사업계획서에서 고른 칸 (plan.ts, 빈 값은 고르지 않음) */
  cell: "",
};

export function intentFilters(intent: SearchIntent, entries: IndexedProgram[]) {
  const { region, district, stage, status, topic } = intent;
  const branch = topics.findIndex(t => t.label === topic);
  const keywords = intent.keywords.map(word => word.trim()).filter(word => normalize(word).length);
  if (district && !entries.some(p => regionsOf(p).includes(region) && p.district === district)) {
    throw new Error("해당 시·군·구를 찾지 못했습니다. 시·도 이름과 함께 적어 주세요.");
  }
  return {
    ...initial, region, district, stage, status, keywords,
    tags: branch >= 0 ? topicTags[branch] : [],
    recommended: true,
  };
}

/** 고른 조건으로 거른다. 검색창에 적은 말과 AI 추천의 낱말은 find.ts 에서. 끝난 사업은 "마감"을 고르거나 관심사업일 때만 나온다. whole 이면 같은 사업의 공고를 하나로 접지 않는다 */
export function filterCatalog(entries: Entry[], filters: typeof initial, saved: number[], whole = false) {
  const { region, district, stage, status, includeWider, savedOnly } = filters;
  const counts = topics.map(() => 0);
  const running = new Set(status === "마감" ? entries.filter(p => p.status !== "마감").map(p => p.series) : []);
  const candidates = entries.filter(p => {
    if (savedOnly && !saved.includes(p.id)) return false;
    if (!savedOnly && p.status === "마감" && (status !== "마감" || p.series && running.has(p.series))) return false;
    if (region && !regionsOf(p).includes(region) && !(includeWider && p.region === "전국")) return false;
    if (district && district !== p.district && !(includeWider && !p.district)) return false;
    if (stage && !(stageTags.includes(stage) ? p.tags.includes(stage) : p.stage.includes(stage))) return false;
    if (status && p.status !== status) return false;
    return filters.topics.every(i => p.links.includes(i));
  });
  const fitting = filters.tags.length ? candidates.filter(p => tagged(p.tags, filters.tags)) : candidates;
  const results = whole ? fitting : foldSeries(fitting);
  results.forEach(p => p.links.forEach(i => counts[i]++));
  // Preserve the existing schedule order for equally relevant results.
  if (filters.recommended) {
    const score = (entry: Entry) => {
      const local = entry.district && entry.district === district ? 2 : Number(regionsOf(entry).includes(region));
      return local + (entry.status === "접수 중" ? 3 : 0);
    };
    results.sort((a, b) => Number(a.status === "마감") - Number(b.status === "마감") || score(b) - score(a));
  }
  return { results, counts };
}
