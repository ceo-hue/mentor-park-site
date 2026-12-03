/**
 * 제안서 (일정·프로그램 제안 + 멘토 프로필). 고객 탭에서 편집하고, 문서 링크로 보낸다.
 * 디자인은 고정(A4 문서), 여기 있는 값만 바꾼다. 화면과 서버가 같이 쓴다.
 */
export type OfferRow = { time: string; what: string; len: string };
export type OfferPlan = {
  name: string;
  /** 띠에 붙는 짧은 표시 (예: 그룹 · 4일) */
  badge: string;
  groups: string;
  days: string;
  perPerson: string;
  /** 장점·주의: 한 줄에 하나 */
  good: string;
  watch: string;
  /** 추천 날짜 A·B와 예비일: 날짜(일)를 쉼표로 (예: 4, 8, 15) */
  setA: string;
  reserveA: string;
  setB: string;
  reserveB: string;
};
export type OfferData = {
  docTag: string;
  /** 머리 띠의 큰 영문 글자 (예: SCHEDULE, PROPOSAL) */
  bandWord: string;
  kicker: string;
  titleLine: string;
  titleEm: string;
  titleTail: string;
  lead: string;
  info: { label: string; value: string }[];
  facts: { num: string; unit: string; label: string }[];
  deckTitle: string;
  deck: { t: string; d: string }[];
  plansTitle: string;
  plans: OfferPlan[];
  scheduleKicker: string;
  scheduleTitle: string;
  year: number;
  month: number;
  available: number[];
  timeLabel: string;
  tables: { title: string; rows: OfferRow[] }[];
  tableNote: string;
  planNote: string;
  reply: string;
};
export type Offer = {
  id: string;
  mentor: string;
  /** 목록에 보이는 이름 (예: 관악S밸리 IR 덱 일정 제안) */
  title: string;
  data: OfferData;
  /** 문서에 탭으로 붙일 멘토 프로필 (멘토 slug) */
  profiles: string[];
  token: string;
  created_at: string;
  updated_at: string;
};

export const MAX_PLANS = 4;
export const MAX_DECK = 6;
export const MAX_FACTS = 4;
export const DOW = ["일", "월", "화", "수", "목", "금", "토"];

/** "4, 8, 15" → [4, 8, 15] (그 달에 있는 날만) */
export function parseDays(text: string, year: number, month: number) {
  const last = new Date(year, month, 0).getDate();
  return [...new Set(text.split(/[^\d]+/).map(Number).filter((d) => Number.isInteger(d) && d >= 1 && d <= last))];
}
export const dayLabel = (year: number, month: number, d: number) => `${month}/${d}(${DOW[new Date(year, month - 1, d).getDay()]})`;

/** 견본: IR DECK 오프라인 멘토링 일정 제안 (처음 만든 PDF와 같은 내용) */
export function sampleOffer(): OfferData {
  return {
    docTag: "IR DECK MENTORING",
    bandWord: "SCHEDULE",
    kicker: "일정 조율 제안",
    titleLine: "IR DECK 오프라인 멘토링",
    titleEm: "진행 방식과 일정",
    titleTail: "을 제안드립니다",
    lead: "참여자 16명이 각자 5장 분량의 IR 덱을 완성하도록 오프라인 멘토링을 진행합니다. 아래 세 가지 진행 방식 중 하나와 가능한 날짜를 함께 정하고자 합니다.",
    info: [
      { label: "대상", value: "참여자 16명" },
      { label: "결과물", value: "1인당 IR 덱 5장" },
      { label: "방식", value: "오프라인 멘토링" },
      { label: "시간", value: "14:00 ~ 18:00 (하루 4시간)" },
      { label: "가능일", value: "12월 중 5일 (2쪽 달력)" },
    ],
    facts: [
      { num: "16", unit: "명", label: "참여자" },
      { num: "5", unit: "장", label: "1인당 IR 덱" },
      { num: "80", unit: "장", label: "전체 검토 슬라이드" },
      { num: "4", unit: "시간", label: "하루 진행 (14:00 ~ 18:00)" },
    ],
    deckTitle: "1인 5장 덱 구성",
    deck: [
      { t: "문제", d: "고객이 겪는 문제와 지금 쓰는 대안" },
      { t: "해결방안", d: "우리의 해결 방법과 핵심 흐름" },
      { t: "현재 실행상황", d: "지금까지 만든 것, 고객 반응과 성과" },
      { t: "자본 투입·성장 계획", d: "지원받으면 어디에 자본을 투입해 성장시킬지" },
      { t: "팀", d: "실행할 사람과 역할, 관련 경험" },
    ],
    plansTitle: "진행 방식 3안",
    plans: [
      { name: "4인 그룹 멘토링", badge: "그룹 · 4일", groups: "4명 × 4그룹", days: "4일 (회당 14:00 ~ 18:00)", perPerson: "약 50분", good: "그룹 안에서 서로의 덱을 보며 배우는 효과\n인원과 시간이 고르게 배분됨", watch: "진행일이 4일 필요", setA: "4, 8, 15, 16", reserveA: "18", setB: "8, 15, 16, 18", reserveB: "4" },
      { name: "5인 그룹 멘토링", badge: "그룹 · 3일", groups: "5명 × 2그룹 + 6명 × 1그룹", days: "3일 (회당 14:00 ~ 18:00)", perPerson: "약 40분 (6인 그룹 약 35분)", good: "진행일이 3일로 가장 짧음\n참여자 일정 맞추기가 쉬움", watch: "1인당 피드백 시간이 가장 짧음\n6인 그룹은 시간이 빠듯함", setA: "4, 8, 15", reserveA: "16, 18", setB: "8, 15, 16", reserveB: "4, 18" },
      { name: "1:1 개인 멘토링", badge: "개인 · 4일", groups: "1인 1시간 × 하루 4명", days: "4일 (회당 14:00 ~ 18:00)", perPerson: "60분 (1:1)", good: "덱 5장을 1:1로 가장 깊게 검토\n사업 내용 보안에 유리", watch: "진행일이 4일 필요\n참여자끼리 배우는 효과는 없음", setA: "4, 8, 15, 16", reserveA: "18", setB: "8, 15, 16, 18", reserveB: "4" },
    ],
    scheduleKicker: "12월 일정",
    scheduleTitle: "멘토 가능일과 추천 배치",
    year: 2026,
    month: 12,
    available: [4, 8, 15, 16, 18],
    timeLabel: "14:00 ~ 18:00",
    tables: [
      { title: "그룹 멘토링 (1안 · 2안)", rows: [
        { time: "14:00", what: "오리엔테이션 · 5장 덱 구조 안내", len: "20분" },
        { time: "14:20", what: "참여자별 덱 리뷰와 피드백 (순서대로)", len: "약 3시간" },
        { time: "17:30", what: "공통 질문 정리 · 수정 방향과 다음 단계", len: "30분" },
      ] },
      { title: "1:1 개인 멘토링 (3안)", rows: [
        { time: "14:00", what: "1번 참여자 1:1 덱 리뷰", len: "60분" },
        { time: "15:00", what: "2번 참여자 1:1 덱 리뷰", len: "60분" },
        { time: "16:00", what: "3번 참여자 1:1 덱 리뷰", len: "60분" },
        { time: "17:00", what: "4번 참여자 1:1 덱 리뷰", len: "60분" },
      ] },
    ],
    tableNote: "그룹 멘토링의 1인당 시간은 참여 인원에 따라 1안 약 50분, 2안 약 40분(6인 그룹 약 35분)입니다.",
    planNote: "A·B는 시작 날짜가 다른 배치입니다. 참여자 일정에 따라 가능일 안에서 날짜를 바꿀 수 있습니다.",
    reply: "원하시는 진행 방식과 가능한 날짜를 표시해 회신해 주시면, 확정 일정과 그룹 편성안을 다시 보내드리겠습니다.",
  };
}

/** 빈 제안서 (다른 주제로 새로 쓸 때) */
export function blankOffer(): OfferData {
  const s = sampleOffer();
  const now = new Date();
  return {
    ...s,
    docTag: "MENTORING PROGRAM",
    bandWord: "PROPOSAL",
    kicker: "프로그램 제안",
    titleLine: "",
    titleEm: "",
    titleTail: "",
    lead: "",
    info: [{ label: "대상", value: "" }],
    facts: [],
    deckTitle: "프로그램 구성",
    deck: [{ t: "", d: "" }],
    plansTitle: "진행 방식",
    plans: [{ ...s.plans[0], name: "", badge: "", groups: "", days: "", perPerson: "", good: "", watch: "", setA: "", reserveA: "", setB: "", reserveB: "" }],
    scheduleKicker: "일정",
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    available: [],
    tables: [{ title: "하루 시간표", rows: [{ time: "", what: "", len: "" }] }],
    tableNote: "",
    planNote: "",
  };
}

/** 저장 전에 모양과 길이를 맞춘다 (화면에서 온 값을 그대로 믿지 않는다) */
export function normalizeOffer(raw: unknown): OfferData {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<Record<keyof OfferData, unknown>>;
  const base = sampleOffer();
  const t = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
  const arr = <T>(v: unknown, max: number, map: (x: Record<string, unknown>) => T): T[] =>
    (Array.isArray(v) ? v : []).slice(0, max).map((x) => map(x && typeof x === "object" ? (x as Record<string, unknown>) : {}));
  const year = Number(r.year);
  const month = Number(r.month);
  const y = Number.isInteger(year) && year >= 2020 && year <= 2100 ? year : base.year;
  const mo = Number.isInteger(month) && month >= 1 && month <= 12 ? month : base.month;
  const last = new Date(y, mo, 0).getDate();
  return {
    docTag: t(r.docTag, 40),
    bandWord: t(r.bandWord, 16).toUpperCase(),
    kicker: t(r.kicker, 40),
    titleLine: t(r.titleLine, 80),
    titleEm: t(r.titleEm, 60),
    titleTail: t(r.titleTail, 60),
    lead: t(r.lead, 1200),
    info: arr(r.info, 10, (x) => ({ label: t(x.label, 12), value: t(x.value, 80) })),
    facts: arr(r.facts, MAX_FACTS, (x) => ({ num: t(x.num, 8), unit: t(x.unit, 6), label: t(x.label, 40) })),
    deckTitle: t(r.deckTitle, 40),
    deck: arr(r.deck, MAX_DECK, (x) => ({ t: t(x.t, 30), d: t(x.d, 80) })),
    plansTitle: t(r.plansTitle, 40),
    plans: arr(r.plans, MAX_PLANS, (x) => ({
      name: t(x.name, 40), badge: t(x.badge, 20), groups: t(x.groups, 60), days: t(x.days, 60), perPerson: t(x.perPerson, 60),
      good: t(x.good, 400), watch: t(x.watch, 400), setA: t(x.setA, 60), reserveA: t(x.reserveA, 60), setB: t(x.setB, 60), reserveB: t(x.reserveB, 60),
    })),
    scheduleKicker: t(r.scheduleKicker, 40),
    scheduleTitle: t(r.scheduleTitle, 60),
    year: y,
    month: mo,
    available: [...new Set((Array.isArray(r.available) ? r.available : []).map(Number).filter((d) => Number.isInteger(d) && d >= 1 && d <= last))].sort((a, b) => a - b),
    timeLabel: t(r.timeLabel, 40),
    tables: arr(r.tables, 4, (x) => ({ title: t(x.title, 60), rows: arr(x.rows, 12, (row) => ({ time: t(row.time, 12), what: t(row.what, 80), len: t(row.len, 16) })) })),
    tableNote: t(r.tableNote, 400),
    planNote: t(r.planNote, 400),
    reply: t(r.reply, 600),
  };
}
