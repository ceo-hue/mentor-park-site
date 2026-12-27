import type { Entry, Program } from "./catalog";
import { regionsOf } from "./region";

/**
 * 창업 내비게이션: 사업계획서 한 장.
 * 사업계획서는 준비 단계가 아니라 모든 준비가 담기는 그릇이고, 문제 인식과 실현 가능성이 맞물리는 것이 PMF다.
 * 칸을 순서 · 점수 · 달성으로 보여 주지 않는다. 비어 있는 칸이 곧 제안이고, 고르는 것은 창업자가 한다.
 */
export type Part = "problem" | "solution" | "fit" | "growth" | "team" | "apply";
type CellInfo = { label: string; part: Part; /** 함께 찾는 기관 종류 */ place?: string; /** 한 칸이 아니라 사업계획서 전체를 보고 뽑는 사업: 공고의 종류로 잇는다 */ kinds?: string[]; /** 새로 수집되어 아직 읽지 않은 공고는 이름으로만 짐작한다 */ name: RegExp };
export const cells = {
  problem: { label: "고객의 문제", part: "problem", name: /고객 ?(발굴|인터뷰)|창업 ?탐색/ },
  alternative: { label: "기존 대안", part: "problem", name: /시장 ?조사/ },
  market: { label: "시장반응", part: "fit", name: /크라우드 ?펀딩|팝업|시장 ?(검증|반응)/ },
  poc: { label: "PoC", part: "solution", name: /PoC|실증|오픈 ?이노베이션/i },
  proto: { label: "시제품 · MVP", part: "solution", place: "메이커스페이스", name: /시제품|시작품|MVP|제품화/ },
  ip: { label: "IP", part: "solution", place: "지식재산센터", name: /특허|지식재산|\bIP\b/ },
  rnd: { label: "R&D", part: "solution", name: /R&D|기술 ?개발|연구 ?개발/ },
  model: { label: "수익 모델", part: "growth", name: /(비즈니스|사업|수익) ?모델/ },
  promo: { label: "마케팅", part: "growth", place: "소상공인지원센터", name: /마케팅|홍보|브랜딩/ },
  sales: { label: "판로개척", part: "growth", place: "소상공인지원센터", name: /판로|수출|해외 ?(진출|전시)|입점|박람회/ },
  invest: { label: "투자유치", part: "growth", name: /투자|IR\b|TIPS|LIPS|팁스|액셀러레이/ },
  team: { label: "팀빌딩", part: "team", name: /인건비|채용|팀 ?빌딩/ },
  fund: { label: "패키지 · 사업화 자금", part: "apply", kinds: ["cash"], place: "패키지주관기관", name: /패키지|사업화|창업 ?지원/ },
  space: { label: "보육센터 · 입주 공간", part: "apply", kinds: ["space"], place: "창업보육센터", name: /입주|보육|임차료|임대료/ },
  learn: { label: "멘토링 · 교육", part: "apply", kinds: ["mentor", "learn"], name: /멘토링|교육|아카데미|컨설팅/ },
  contest: { label: "경진대회", part: "apply", kinds: ["contest"], name: /경진|경연|공모전|챌린지|해커톤/ },
  loan: { label: "융자 · 보증", part: "apply", kinds: ["loan"], place: "금융·보증육성", name: /융자|보증|이차보전|정책자금/ },
} satisfies Record<string, CellInfo>;
export type Cell = keyof typeof cells;
export const cellIds = Object.keys(cells) as Cell[];
/** 창업자가 준비하는 칸. 신청 줄은 준비하는 것이 아니라 사업계획서를 내는 곳이다 */
const prepared = cellIds.filter(c => cells[c].part !== "apply");
export const cellOf = (id: string) => id in cells ? cells[id as Cell] as CellInfo : undefined;

export const ages = ["사업자 등록 전", "등록 후 1년 미만", "등록 후 1 ~ 3년", "등록 후 3 ~ 7년", "등록 후 7년 이상"] as const;
/** 업력 자격을 견줄 때 쓰는 해 (구간의 가운데) */
const years = [0, .5, 2, 5, 8];

/** 내 사업계획서: 사업자 등록과 준비해 둔 칸. 이 기기에만 남는다 */
export type Plan = { age: number; have: Cell[] };
export const blank: Plan = { age: 0, have: [] };
const key = "onair-plan";
export function readPlan(value: unknown): Plan {
  const { age, have } = (value && typeof value === "object" ? value : {}) as Partial<Record<keyof Plan, unknown>>;
  return { age: Number.isInteger(age) && ages[age as number] ? age as number : 0, have: Array.isArray(have) ? prepared.filter(c => have.includes(c)) : [] };
}
export function loadPlan(): Plan {
  try { return readPlan(JSON.parse(localStorage.getItem(key) || "null")); } catch { return blank; }
}
export function savePlan(plan: Plan) {
  try { localStorage.setItem(key, JSON.stringify(plan)); } catch { /* Browser storage may be disabled. */ }
}

/** 공고를 읽고 표시한 자격과 쓰임 (public/support/fits.json). c 는 바로 채워 주는 칸, d 는 지원 내용에 함께 들어 있는 칸 */
export type Fit = {
  /** 창업자가 신청하는 사업이 아님 */
  x?: 1;
  reg?: "before" | "after" | "both" | "before?" | "after?" | "?";
  from?: number; until?: number; amin?: number; amax?: number;
  who?: string[]; field?: string[]; only?: string; type?: "tech" | "small" | "social"; sme?: 1;
  kind: string; q: string[]; needs?: string[]; get?: string; via?: string; c?: Cell[]; d?: Cell[];
};
export type Fits = Record<string, Fit>;

export const labels: Record<"who" | "field" | "type" | "needs", Record<string, string>> = {
  who: { youth: "청년", middle: "중장년", women: "여성", student: "학생", researcher: "연구원", restart: "재창업", foreigner: "외국인",
    disabled: "장애인", migrant: "지역 이주", defector: "북한이탈주민", veteran: "제대군인" },
  field: { ict: "소프트웨어 · AI", make: "제조", bio: "바이오 · 의료", green: "환경 · 에너지", mobility: "모빌리티", food: "식품 · 농업", local: "음식점 · 로컬",
    tour: "관광", fashion: "패션 · 뷰티", culture: "콘텐츠 · 공예", sport: "스포츠", sea: "해양 · 수산", social: "사회문제", defense: "방산", fin: "금융" },
  type: { tech: "기술창업", small: "소상공인", social: "사회적 목적" },
  needs: { proto: "시제품", sales: "매출", credit: "신용 심사", tech: "특허 · 기술", site: "사업장", hire: "직원", cert: "인증", invested: "투자", team: "팀" },
};
/** 준비해 둔 칸이 공고의 조건을 채운다 */
const meets: Record<string, Cell> = { proto: "proto", tech: "ip", invested: "invest", team: "team" };

/** 사업자 등록과 업력만 본 자격 */
export const accepts = (fit: Fit, age: number) => fit.reg !== (age ? "before" : "after")
  && !(age && (fit.until !== undefined && years[age] >= fit.until || fit.from !== undefined && years[age] < fit.from));
/** 공고의 조건과 내 사업계획서를 견준다. 신청할 수 없으면 undefined, 있으면 공고에서 확인할 조건 */
export function gate(p: Entry, fit: Fit | undefined, { age, have }: Plan): string[] | undefined {
  if (p.status === "마감") return;
  if (!fit) {
    if (p.stage && !(age ? /초기|도약|재도전|공통/ : /예비|공통/).test(p.stage)) return;
    return ["신청 자격"];
  }
  if (fit.x || !accepts(fit, age)) return;
  const check: string[] = [];
  if (!age && fit.reg === "before") check.push("등록 전에만 신청");
  else if (fit.reg === "?" || fit.reg === (age ? "before?" : "after?")) check.push(age ? "등록 후 신청 여부" : "등록 전 신청 여부");
  if (fit.amax !== undefined) check.push(`${fit.amax}세 이하`);
  if (fit.amin !== undefined) check.push(`${fit.amin}세 이상`);
  const who = (fit.who ?? []).filter(w => !(w === "youth" && fit.amax !== undefined || w === "middle" && fit.amin !== undefined));
  if (who.length) check.push(who.map(w => labels.who[w]).join(" 또는 "));
  if (fit.only) check.push(fit.only === "분야" ? "모집 분야" : fit.only);
  else if (fit.field) check.push(fit.field.length > 3 ? "모집 분야" : fit.field.map(f => labels.field[f]).join(", "));
  if (fit.type && !(fit.type === "social" && fit.field?.includes("social"))) check.push(labels.type[fit.type]);
  for (const need of fit.needs ?? []) if (!have.includes(meets[need])) check.push(labels.needs[need]);
  if (fit.via) check.push(fit.via);
  return [...new Set(check)];
}

export const fills = (p: Program, fit: Fit | undefined, cell: Cell) => {
  const { kinds, name } = cells[cell] as CellInfo;
  if (!fit) return name.test(p.name) ? .5 : 0;
  return fit.c?.includes(cell) || kinds?.includes(fit.kind) ? 2 : fit.d?.includes(cell) ? 1 : 0;
};
/** 한 업종만 받는 사업은 누구나 신청하는 사업 다음에 */
const narrow = (fit?: Fit) => !!fit?.field && !fit.field.some(f => f === "ict" || f === "make");
/** 정해진 사람 · 업종만 받는 사업을 뒤로 미루는 정도. asked 는 찾는 사람이 말한 대상과 업종 */
export function audience(fit: Fit | undefined, asked?: Set<string | undefined>) {
  if (!fit) return 0;
  const told = (words?: string[]) => words?.some(w => asked?.has(w));
  const who = fit.who?.length && !told(fit.who) ? fit.who.includes("youth") ? 1 : 6 : 0;
  return who + (fit.only ? 6 : narrow(fit) && !told(fit.field) ? 5 : 0);
}
export const when = { "접수 중": 3, "수시 공고": 3, "접수 예정": 2, "일정 확인": 1, "마감": 0 };

export type Filled = { list: Entry[]; notes: Map<number, { get: string; check: string[] }> };
/** 고른 칸을 채워 주는 사업. 그 칸이 목적인 사업, 신청 시기, 확인할 조건이 적은 순서 */
export function fill(entries: Entry[], fits: Fits, cell: Cell, plan: Plan, region = "", district = ""): Filled {
  const notes: Filled["notes"] = new Map(), kept: { p: Entry; s: number }[] = [];
  for (const p of entries) {
    const fit = fits[p.id], use = fills(p, fit, cell), check = use ? gate(p, fit, plan) : undefined;
    if (!check) continue;
    notes.set(p.id, { get: fit?.get ?? "", check });
    kept.push({ p, s: use * 8 + when[p.status] * 1.5 - Math.min(check.length, 4) - audience(fit) - (fit?.sme ? 2 : 0)
      // 지역을 고르지 않았으면 누구나 신청하는 전국 사업부터
      + (region ? regionsOf(p).includes(region) ? 2 : 0 : p.region === "전국" ? 3 : 0) + (p.district ? p.district === district ? 2 : -2 : 0) });
  }
  return { list: kept.sort((a, b) => b.s - a.s).map(k => k.p), notes };
}

/** 칸마다 채워 주는 사업의 수. 같은 사업의 공고는 하나로 센다 */
export function tally(entries: Entry[], fits: Fits, plan: Plan) {
  const found = Object.fromEntries(cellIds.map(c => [c, new Set<number>()])) as Record<Cell, Set<number>>;
  for (const p of entries) if (gate(p, fits[p.id], plan)) for (const c of cellIds) if (fills(p, fits[p.id], c)) found[c].add(p.series ?? p.id);
  return Object.fromEntries(cellIds.map(c => [c, found[c].size])) as Record<Cell, number>;
}

let cache: Promise<Fits> | undefined;
export function loadFits() {
  cache ??= fetch("/support/fits.json").then(r => { if (!r.ok) throw Error(); return r.json() as Promise<Fits>; })
    .catch(error => { cache = undefined; throw error; });
  return cache;
}
