import { regionsOf, type Entry } from "./catalog";

/**
 * 창업 내비게이션의 위치 짚기.
 * 창업을 판단하지 않는다. 손에 있는 것과 고객이 실제로 한 일에 맞춰 필요한 요소를 제안하고, 고르는 것은 창업자가 한다.
 * 단계 · 자격 · 점수를 판정처럼 보여 주지 않는다. 자격은 공고에서 확인할 조건으로만 적는다.
 */
export const holds = ["아직 없음", "아이디어", "시제품", "작동 확인", "판매 중"] as const;
export const reactions = ["아직 없음", "문제를 이야기함", "써 봄", "돈을 냄", "다시 찾음"] as const;
export const ages = ["사업자 등록 전", "등록 후 1년 미만", "등록 후 1 ~ 3년", "등록 후 3 ~ 7년", "등록 후 7년 이상"] as const;
/** 업력 자격을 견줄 때 쓰는 해 (구간의 가운데) */
const years = [0, .5, 2, 5, 8];
export const fields = [
  { id: "ict", label: "앱 · 소프트웨어 · AI", type: "tech" }, { id: "make", label: "제조 · 기계", type: "tech" },
  { id: "bio", label: "바이오 · 의료", type: "tech" }, { id: "green", label: "환경 · 에너지", type: "tech" },
  { id: "mobility", label: "모빌리티 · 물류", type: "tech" }, { id: "food", label: "식품 · 농업", type: "small" },
  { id: "local", label: "음식점 · 가게 · 로컬", type: "small" }, { id: "tour", label: "관광", type: "" },
  { id: "fashion", label: "패션 · 뷰티", type: "" }, { id: "culture", label: "콘텐츠 · 공예", type: "" },
  { id: "sport", label: "스포츠", type: "" }, { id: "sea", label: "해양 · 수산", type: "" },
  { id: "social", label: "사회문제 해결", type: "social" },
] as const;
export const lives = ["39세 이하", "40대", "50세 이상"] as const;
const lifeYears = [30, 45, 55];
/** 나를 위해 만든 사업이 있는 사람 */
export const people = [
  { id: "women", label: "여성" }, { id: "student", label: "학생" }, { id: "researcher", label: "연구원" },
  { id: "restart", label: "재창업" }, { id: "foreigner", label: "외국인" }, { id: "disabled", label: "장애인" },
] as const;
/** 갖추면 새로 열리는 것 */
export const proofs = [
  { id: "team", label: "팀" }, { id: "tech", label: "특허 · 기술" }, { id: "site", label: "사업장" },
  { id: "hire", label: "직원" }, { id: "cert", label: "인증" }, { id: "invested", label: "투자" },
] as const;

/** 답하지 않은 칸은 비어 있고, 비어 있는 칸으로는 거르지 않는다. 지역은 검색 조건의 지역을 함께 쓴다 */
export type Place = {
  hold?: number; reaction?: number; /** 고객이 기업 · 기관 */ biz?: boolean; age?: number; field?: string; life?: number;
  who?: string[]; proof?: string[];
  /** 결과에서 고른 문: 하나를 갖추면 열리는 사업, 또는 등록 전에만 신청하는 사업("before") */
  door?: Door;
  /** 결과에서 고른 요소 */
  kind?: Kind;
};
export type Door = "reg" | "item" | "proto" | "sales" | "before" | typeof proofs[number]["id"];

export type Question = "customer" | "works" | "wants" | "field" | "repeats" | "expands";
export const questions: Record<Question, { label: string; step: [number, number] }> = {
  customer: { label: "누구의 어떤 문제인가", step: [1, 5] },
  works: { label: "의도대로 되는가", step: [2, 6] },
  wants: { label: "고객이 원하는가", step: [2, 5] },
  field: { label: "현장에서도 되는가", step: [2, 6] },
  repeats: { label: "다시 찾는가", step: [3, 6] },
  expands: { label: "넓혀도 되는가", step: [3, 7] },
};
/** 지원사업이 거의 없어 사람을 먼저 만나는 질문 */
export const needsPeople = (focus: Question[]) => focus.some(q => q === "customer" || q === "wants" || q === "repeats");

/** 답 → 함께 살필 질문. 고객 근거가 없으면 고객부터, 있으면 PoC → MVP → 재구매 → 확장. 둘이 적힌 칸은 함께 확인한다 */
const grid: Question[][][] = [
  [["customer"], ["customer"], ["customer"], ["customer"], ["customer"]],
  [["customer"], ["works"], ["works"], ["works"], ["works"]],
  [["customer"], ["works"], ["works", "wants"], ["works"], ["works"]],
  [["customer"], ["wants"], ["wants"], ["repeats"], ["expands"]],
  [["customer"], ["wants"], ["wants"], ["repeats"], ["expands"]],
];
export function focusOf({ hold, reaction, biz }: Place): Question[] {
  if (hold === 0) return ["customer"];
  // 기업 · 기관 고객에게는 써 보게 하는 것이 곧 현장 실증이다
  if (biz && hold === 3 && reaction) return reaction > 2 ? ["field"] : ["field", "wants"];
  return hold === undefined || reaction === undefined ? [] : grid[hold][reaction];
}
/** 7단계 항로에서 지금 서 있는 곳 */
export function hereOf(place: Place) {
  const [first] = focusOf(place);
  return first && place.age !== undefined ? questions[first].step[Number(place.age > 0)] : 0;
}

/** 공고를 읽고 표시한 자격과 쓰임 (public/support/fits.json) */
export type Fit = {
  /** 창업자가 신청하는 사업이 아님 */
  x?: 1;
  reg?: "before" | "after" | "both" | "before?" | "after?" | "?";
  from?: number; until?: number; amin?: number; amax?: number;
  who?: string[]; field?: string[]; only?: string; type?: "tech" | "small" | "social"; sme?: 1;
  kind: string; q: string[]; needs?: string[]; get?: string; via?: string;
};
export type Fits = Record<string, Fit>;

const kinds = {
  people: ["mentor", "learn", "net"], make: ["build", "rnd"], right: ["ip", "cert", "tax"], reach: ["customer", "field", "sell", "global"],
  money: ["cash", "contest", "hire"], space: ["space"], loan: ["loan"], invest: ["invest"],
};
export type Kind = keyof typeof kinds;
/** 제안하는 요소의 이름 */
export const elementLabel: Record<Kind, string> = {
  people: "멘토 · 교육", make: "시제품 · 기술", right: "특허 · 인증", reach: "고객 · 판로",
  money: "사업화 자금", space: "입주 공간", loan: "융자 · 보증", invest: "투자",
};
const kindOf = (fit: Fit) => (Object.keys(kinds) as Kind[]).find(k => kinds[k].includes(fit.kind)) ?? "people";
/** 질문마다 먼저 볼 갈래. 0은 아직 볼 때가 아님 */
const weight: Record<Question, Record<Kind, number>> = {
  customer: { people: 3, reach: 3, money: 1, make: 1, right: 0, space: 0, loan: 0, invest: 0 },
  works: { make: 3, right: 3, people: 2, money: 2, reach: 1, space: 1, loan: 0, invest: 0 },
  wants: { reach: 3, money: 3, people: 2, make: 2, right: 1, space: 1, loan: 0, invest: 1 },
  field: { reach: 3, right: 3, make: 2, money: 2, invest: 1, people: 1, space: 1, loan: 1 },
  repeats: { reach: 3, people: 3, money: 1, make: 1, loan: 1, right: 1, space: 0, invest: 0 },
  expands: { invest: 3, reach: 3, loan: 2, money: 2, make: 2, right: 2, people: 1, space: 1 },
};

export type Gate = { no: boolean; missing: Door[]; check: string[] };
const proofLabel: Record<string, string> = { ...Object.fromEntries(proofs.map(p => [p.id, p.label])), proto: "시제품", sales: "매출" };

/** 공고에 적힌 조건과 답을 견준다. missing 은 갖추면 되는 것, check 는 공고에서 확인할 조건 */
export function gate(p: Entry, fit: Fit | undefined, place: Place, region: string): Gate {
  const missing: Door[] = [], check: string[] = [];
  // 새로 수집되어 아직 자격을 읽지 않은 공고: 적힌 단계로만 거르고, 맨 뒤에 둔다
  if (!fit) {
    const early = /예비|공통/.test(p.stage), later = /초기|도약|재도전|공통/.test(p.stage);
    return { no: p.status === "마감" || !!p.stage && place.age !== undefined && !(place.age ? later : early), missing, check: ["신청 자격"] };
  }
  let no = !!fit.x || p.status === "마감";
  const { hold, reaction, age, field, life, who, proof } = place;
  if (age !== undefined) {
    if (!age) {
      if (fit.reg === "after") missing.push("reg");
      else if (fit.reg === "?" || fit.reg === "after?") check.push("등록 전 신청");
    } else {
      if (fit.reg === "before") no = true;
      else if (fit.reg === "?" || fit.reg === "before?") check.push("등록 후 신청");
      if (fit.until !== undefined && years[age] >= fit.until || fit.from !== undefined && years[age] < fit.from) no = true;
    }
  }
  if (life !== undefined) {
    if (fit.amax !== undefined && lifeYears[life] > fit.amax || fit.amin !== undefined && lifeYears[life] < fit.amin) no = true;
    if (fit.amax === undefined && fit.who?.includes("youth") && life > 0) { if (life > 1) no = true; else check.push("청년 나이"); }
    if (fit.who?.includes("middle") && !life) no = true;
  } else if (fit.amax !== undefined || fit.who?.includes("youth")) check.push("나이");
  const must = fit.who?.filter(w => w !== "youth" && w !== "middle" && w !== "migrant") ?? [];
  if (must.length && !must.some(w => who?.includes(w))) {
    if (who || !people.some(q => must.includes(q.id))) no = true;
    else check.push("대상 조건");
  }
  const mine = fields.find(f => f.id === field);
  if (fit.field) {
    if (mine) no ||= !fit.field.includes(mine.id);
    else if (field === undefined && hold !== 0) check.push("분야");
    else no = true;
  }
  if (fit.only) check.push(fit.only);
  if (mine) {
    if (fit.type === "social" && mine.type !== "social") no = true;
    if (fit.type === "small" && mine.type === "tech") check.push("소상공인");
    if (fit.type === "tech" && mine.type !== "tech") check.push("기술창업");
  } else if (fit.type === "social") check.push("사회적 목적");
  if (hold === 0 && kindOf(fit) !== "people") missing.push("item");
  for (const need of fit.needs ?? []) {
    if (need === "proto") { if (hold !== undefined && hold < 2) missing.push("proto"); }
    else if (need === "sales") { if (reaction !== undefined && reaction < 3 || hold === 0) missing.push("sales"); }
    else if (need === "credit") check.push("신용 심사");
    else if (proof?.includes(need)) continue;
    else if (need === "team") check.push("팀");
    // 사업장은 등록할 때 함께 생긴다고 본다
    else if (need === "site" && missing.includes("reg")) continue;
    // 갖춘 것을 묻기 전에는 거르지 않고 확인할 조건으로 둔다. 투자와 직원은 없는 쪽이 보통이다
    else if (proof || hold !== undefined && need === "invested" || age === 0 && (need === "site" || need === "hire")) missing.push(need as Door);
    else check.push(proofLabel[need] ?? need);
  }
  if (region && !p.district && fit.via === "비수도권 우선" && ["서울", "경기", "인천"].includes(region)) check.push(fit.via);
  else if (fit.via && fit.via !== "비수도권 우선") check.push(fit.via);
  if (region && p.district && regionsOf(p).includes(region)) check.push(p.district);
  return { no, missing, check: [...new Set(check)] };
}

const when = { "접수 중": 3, "수시 공고": 3, "접수 예정": 2, "일정 확인": 1, "마감": -9 };
function score(p: Entry, fit: Fit, g: Gate, place: Place, focus: Question[], region: string, district: string) {
  const [main, ...rest] = fit.q;
  const helps = focus.includes(main as Question) ? 6 : rest.some(q => focus.includes(q as Question)) ? 4 : main === "any" ? 2 : main === "base" ? 0 : -2;
  const mine = fields.find(f => f.id === place.field);
  const near = p.district && p.district === district;
  const checks = g.check.filter(c => !near || c !== district);
  return helps + (focus.length ? Math.max(...focus.map(q => weight[q][kindOf(fit)])) : 0) + when[p.status]
    + (checks.length ? 0 : 2) - 2 * Math.max(0, checks.length - 1) - (fit.only ? 6 : 0)
    + (fit.sme ? 0 : 2) + (fit.who?.some(w => place.who?.includes(w)) ? 1 : 0)
    + (fit.type && fit.type !== "tech" && fit.type === mine?.type ? 2 : 0)
    + (region && regionsOf(p).includes(region) ? 1 : 0) + (near ? 1 : p.district && !district ? -2 : 0) + (mine && fit.field?.includes(mine.id) ? 1 : 0);
}

/** 해마다 다시 나오는 같은 사업은 한 번만 */
const stem = (p: Entry) => p.name.replace(/[^가-힣A-Za-z]/g, "").replace(/지원사업|지원/g, "").slice(0, 9) + p.region;
/** 맨 앞에 놓는 다섯 */
const lead = 5;

export type Guide = { list: Entry[]; first: Set<number>; notes: Map<number, { get: string; check: string[]; element: string }>;
  /** 제안하는 요소와 그 요소의 사업 수 */
  elements: { id: Kind; count: number }[];
  doors: { id: Door; count: number }[] };

/** 이미 지역·검색어로 추린 목록을 받아, 조건이 어긋나지 않는 사업을 필요한 요소 순서로 놓는다 */
export function guide(entries: Entry[], fits: Fits, place: Place, region = "", district = ""): Guide {
  const focus = focusOf(place), notes: Guide["notes"] = new Map(), tally = new Map<Door, number>(), found = new Map<Kind, number>();
  const count = (d: Door) => tally.set(d, (tally.get(d) ?? 0) + 1);
  const kept: { p: Entry; fit?: Fit; s: number }[] = [];
  for (const p of entries) {
    const fit = fits[p.id], g = gate(p, fit, place, region);
    if (g.no) continue;
    if (!fit) {
      if (!place.door && !place.kind) { notes.set(p.id, { get: "", check: g.check, element: "" }); kept.push({ p, s: -99 }); }
      continue;
    }
    const only = !place.age && place.age !== undefined && (fit.reg === "before" || fit.reg === "before?");
    if (g.missing.length === 1) count(g.missing[0]);
    else if (!g.missing.length && only) count("before");
    const here = !place.door ? !g.missing.length
      : place.door === "before" ? !g.missing.length && only : g.missing.length === 1 && g.missing[0] === place.door;
    if (!here) continue;
    const kind = kindOf(fit);
    found.set(kind, (found.get(kind) ?? 0) + 1);
    if (place.kind && place.kind !== kind) continue;
    notes.set(p.id, { element: elementLabel[kind], get: fit.get ?? "", check: g.check.filter(c => c !== p.district) });
    kept.push({ p, fit, s: score(p, fit, g, place, focus, region, district) });
  }
  if (focus.length) kept.sort((a, b) => b.s - a.s);
  const first: Entry[] = [], used = new Map<Kind, number>(), seen = new Set<string>();
  if (focus.length && !place.door && !place.kind) for (const { p, fit } of kept) {
    if (!fit) break;
    const kind = kindOf(fit);
    if (first.length === lead) break;
    // 같은 갈래는 둘까지, 지금 볼 때가 아닌 갈래와 좁은 분야는 앞에 두지 않는다
    if ((used.get(kind) ?? 0) > 1 || seen.has(stem(p)) || fit.only
      || !focus.some(q => weight[q][kind]) && !focus.includes(fit.q[0] as Question)) continue;
    used.set(kind, (used.get(kind) ?? 0) + 1); seen.add(stem(p)); first.push(p);
  }
  const need = (k: Kind) => Math.max(...focus.map(q => weight[q][k]));
  const front = new Set(first.map(p => p.id));
  return {
    elements: (Object.keys(kinds) as Kind[]).filter(k => need(k) > 0 && (found.get(k) || k === place.kind)).sort((a, b) => need(b) - need(a))
      .slice(0, 6).map(id => ({ id, count: found.get(id) ?? 0 })),
    first: front, notes, list: [...first, ...kept.map(k => k.p).filter(p => !front.has(p.id))],
    doors: [...tally].map(([id, count]) => ({ id, count })).sort((a, b) => Number(b.id === "before") - Number(a.id === "before") || b.count - a.count),
  };
}

export const doorLabel: Record<Door, string> = {
  before: "등록 전에만 신청", reg: "사업자 등록", item: "아이템", proto: "시제품", sales: "매출",
  team: "팀", tech: "특허 · 기술", site: "사업장", hire: "직원", cert: "인증", invested: "투자",
};

let cache: Promise<Fits> | undefined;
export function loadFits() {
  cache ??= fetch("/support/fits.json").then(r => { if (!r.ok) throw Error(); return r.json() as Promise<Fits>; })
    .catch(error => { cache = undefined; throw error; });
  return cache;
}

/** 저장해 둔 답을 되살릴 때, 모양이 다른 값은 버린다 */
export function readPlace(value: unknown): Place | undefined {
  if (!value || typeof value !== "object") return undefined;
  const v = value as Record<string, unknown>, place: Place = {};
  const index = (x: unknown, size: number) => Number.isInteger(x) && (x as number) >= 0 && (x as number) < size ? x as number : undefined;
  const ids = (x: unknown, list: readonly { id: string }[]) => Array.isArray(x) ? x.filter(i => list.some(l => l.id === i)) as string[] : undefined;
  place.hold = index(v.hold, holds.length);
  place.reaction = index(v.reaction, reactions.length);
  if (typeof v.biz === "boolean") place.biz = v.biz;
  place.age = index(v.age, ages.length);
  place.life = index(v.life, lives.length);
  if (fields.some(f => f.id === v.field)) place.field = v.field as string;
  place.who = ids(v.who, people);
  place.proof = ids(v.proof, proofs);
  if (typeof v.kind === "string" && v.kind in kinds) place.kind = v.kind as Kind;
  if (typeof v.door === "string" && v.door in doorLabel) place.door = v.door as Door;
  return place;
}
