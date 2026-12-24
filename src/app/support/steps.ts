import type { Entry } from "./catalog";

/**
 * 창업 내비게이션: 등록 전 세 단계 → 사업자 등록 → 등록 후 세 단계.
 * 단계마다 목표 하나와 통과 기준이 있고, core 는 그 목표에 바로 맞는 사업(번호는 programs.json)이다.
 */
export type Step = {
  id: number;
  name: [string, string];
  when: string;
  goal: string;
  pass: string;
  note?: string;
  core: number[];
  /** 소상공인·로컬 길이 따로 있는 단계 */
  local?: number[];
  fits: (p: Entry) => boolean;
  /** 이 단계에서 만나는 투자사 (등록 후부터) */
  investors?: Backers;
  localInvestors?: Backers;
};

/** 투자사 찾기 화면을 조건이 걸린 채로 연다. count 는 투자사 자료와 같아야 한다 (steps.test.ts) */
export type Backers = { label: string; count: number; query: string; /** 소재지 자료가 있어 지역을 이어받는다 */ regional: boolean };
const accelerators: Backers = { label: "액셀러레이터", count: 547, query: "kind=ac", regional: true };
const tips: Backers = { label: "TIPS 운영사", count: 125, query: "kind=tips", regional: true };
const lips: Backers = { label: "LIPS 운영사", count: 60, query: "lips=1", regional: true };
const ventures: Backers = { label: "벤처캐피탈", count: 544, query: "kind=vc", regional: false };

export const backersOf = (step: Step, local: boolean) => (local && step.localInvestors) || step.investors;
/** 운영사가 먼저 투자해야 신청할 수 있는 사업이면 그 운영사 */
export function operatorsOf(program: string) {
  if (/LIPS|민간투자연계형 매칭융자/.test(program)) return lips;
  return /팁스\(TIPS\)|TIPS연계형/.test(program) ? tips : undefined;
}
export const backersHref = (b: Backers, region: string) =>
  `/support/investors?${b.query}${b.regional && region ? `&region=${encodeURIComponent(region)}` : ""}`;

const words = (p: Entry) => (p.name + "|" + p.benefit.split("| 개요")[0]).replace(/\s/g, "");
const has = (p: Entry, stage: string) => p.stage.includes(stage);
const early = (p: Entry) => has(p, "예비") && !has(p, "공통");
const grown = (p: Entry) => /초기|도약/.test(p.stage) && !has(p, "예비");
const contest = /경진|경연|콘테스트|챌린지|공모전|창업대전|해커톤/;
const linked = (p: Entry, ...topics: number[]) => topics.some(i => p.links.includes(i));
/** 창업자가 신청하는 사업이 아닌 안내·출자·인력 자료 */
const aside = /기준금리|우대금리|출자|통합공고|장학금|내일배움|일학습|훈련|장려금/;
/** 기관 · 지자체 · 상인회가 신청하거나 시민 행사인 사업 */
const notFounders = new Set([27, 28, 148, 405, 437, 484, 490, 491, 492, 493, 494, 551, 553, 599, 640, 645, 1466, 1629]);
const localPattern = /소상공인|소공인|로컬|골목|상권|마을|지역자원|LIPS/;
export const isLocal = (p: Entry) => localPattern.test(p.name + p.target);

export const steps: Step[] = [
  { id: 1, name: ["문제", "찾기"], when: "사업자 등록 전", goal: "풀어야 할 고객 문제", pass: "고객 인터뷰 기록",
    core: [1438, 483, 1414, 30, 21],
    fits: p => early(p) && /교육|아카데미|스쿨|멘토링|캠프|컨설팅|코칭/.test(words(p)) && !contest.test(p.name) && !/사업화패키지|정책자금|보육/.test(p.form) },
  { id: 2, name: ["아이디어", "검증"], when: "사업자 등록 전", goal: "시제품과 고객 반응", pass: "시제품 · 고객 반응 자료",
    core: [1451, 1452, 37, 1418, 41, 43],
    fits: p => early(p) && (contest.test(p.name) || /시제품|메이커|목업|특허|지식재산|실증|크라우드펀딩/.test(words(p))) },
  { id: 3, name: ["첫", "자금"], when: "사업자 등록 전", goal: "사업화 자금 확보", pass: "사업계획서 · 선정 결과",
    core: [1413, 474, 1425, 1426, 1429, 1424, 545, 542],
    fits: p => early(p) && /사업화패키지|정책자금/.test(p.form) },
  { id: 4, name: ["사업자", "등록"], when: "공고의 등록 기한에 맞춰", goal: "등록 시점과 사업장 주소", pass: "사업자등록증",
    note: "예비창업자 대상 사업은 대부분 사업자 등록 전에만 신청할 수 있습니다. 등록 기한은 공고마다 다릅니다.",
    core: [1436, 1437],
    fits: p => early(p) && /보육·입주공간/.test(p.form) },
  { id: 5, name: ["자리", "잡기"], when: "등록 후 0 ~ 1년", goal: "첫 매출", pass: "매출 자료",
    investors: accelerators,
    core: [1419, 1459, 1447, 520, 519, 1479],
    fits: p => has(p, "초기") && /사업화패키지|정책자금|보육·입주공간/.test(p.form) },
  { id: 6, name: ["제품", "완성"], when: "등록 후 1 ~ 3년", goal: "반복 구매와 실증", pass: "재구매 · 실증 결과",
    investors: tips, localInvestors: lips,
    core: [1421, 1478, 1477, 1458, 1442, 521], local: [475, 477, 479, 509],
    fits: p => grown(p) && !/보험/.test(p.name) && (/R&D/.test(p.form) || linked(p, 1) || /실증|인증/.test(words(p))) },
  { id: 7, name: ["시장", "진입"], when: "등록 후 3년부터", goal: "투자 유치와 판로", pass: "투자 계약 · 판매처",
    investors: ventures, localInvestors: lips,
    core: [1420, 38, 1423, 1469, 1471, 1470, 48], local: [495, 486, 480, 489],
    fits: p => grown(p) && has(p, "도약") && linked(p, 3, 5, 7) },
];

export const stepOf = (id: number) => steps.find(s => s.id === id);

/** 이 단계의 사업인지. 두 길이 있는 단계는 고른 길만, 마감된 사업은 뺀다 */
export function inStep(p: Entry, step: Step, local: boolean) {
  if (p.status === "마감" || aside.test(p.name) || notFounders.has(p.id)) return false;
  if (coreOf(step, local).includes(p.id)) return true;
  if (!step.local) return step.fits(p);
  if (isLocal(p) !== local) return false;
  return step.fits(p) || (local && (step.id === 6 ? linked(p, 0, 1) : linked(p, 3, 5, 7)));
}

export const coreOf = (step: Step, local: boolean) => local && step.local ? step.local : step.core;
