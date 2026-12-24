import type { Place } from "./compass";
import { coreOf, inStep, stepOf } from "./steps";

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
  start?: string;
  end?: string;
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
// Match concrete words from announcements, with spacing normalized like text search.
const tagNames = [
  "시제품", "사업화자금", "청년", "입주공간", "특허",
  "투자유치", "멘토링", "제조", "판로개척", "재창업",
  "마케팅", "장비", "임대료", "기술개발", "수출",
  "교육", "소상공인", "전시회", "인증", "네트워킹",
  "사업계획서", "홍보", "대출", "보증", "바우처",
  "컨설팅", "융자", "해외진출", "디자인", "사무공간",
  "공간", "식품", "콘텐츠", "금형", "목업", "제작비", "소프트웨어",
];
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

/** 광주·전남처럼 함께 운영하는 사업은 두 지역 모두에 속한다 */
export const regionsOf = (program: Program) => program.region.split(" · ");

// 날짜가 정해진 공고를 우선한다. 상시 임차 등 혜택의 기간은 모집 기간이 아니다.
export function getStatus(program: Program, minute: string) {
  if (program.end && minute > program.end) return statuses[4];
  if (program.start && minute < program.start) return statuses[1];
  if (program.start && program.end) return statuses[0];

  const period = (program.period || "").replace(/\s+/g, "");
  const year = Number(minute.slice(0,4));
  if (program.start && /소진/.test(period)) return year === Number(program.start.slice(0,4)) ? statuses[2] : statuses[4];
  if (!/상시|수시|연중/.test(period) || /(?:임차|이용|서비스)상시|접수마감|모집종료/.test(period)) {
    const month = noticeMonth(program);
    if (month > minute.slice(0,6)) return statuses[1];
    // 지난해 통합공고의 사업은 해가 바뀌면 끝난 것으로 본다. 올해 다시 하면 새 통합공고에 있다.
    const edition = Number(program.source?.match(/^(20\d{2})\s*통합공고/)?.[1]);
    return edition && edition < year ? statuses[4] : statuses[3];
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

export function inPlaza(program: Program, minute: string) {
  const status=getStatus(program,minute);
  return status==="접수 중" || status==="수시 공고";
}

const normalize = (value: string) => value.toLowerCase().replace(/[\s·ㆍ‧-]/g, "")
  .replaceAll("deeptech", "딥테크").replaceAll("startup", "스타트업");

export function indexCatalog(data: Program[]) {
  return data.map(p => {
    const text = (p.form + "|" + p.name + "|" + p.benefit).replace(/\s/g, "");
    const links = topics.flatMap((topic, i) => topic.pattern.test(text) ? [i] : []);
    const search = normalize([p.name, p.region + p.district, p.stage, p.agency, p.host,
      p.form, p.target, p.benefit].join("|"));
    const tagText = normalize([p.name, p.form, p.target, p.benefit].join("|"));
    const tags = tagNames.filter(tag => tagText.includes(tag));
    return { ...p, links, search, tags };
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
  /** 창업 내비게이션 단계 (0 = 고르지 않음) */
  step: 0,
  local: false,
  /** 창업 내비게이션에서 짚은 위치 */
  place: undefined as Place | undefined,
};

export function relatedTags(entries: Entry[], selected: string[], branches: number[]) {
  const counts = new Map<string, number>();
  for (const entry of entries) {
    for (const tag of entry.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  const interests = topics.filter((topic, i) => branches.includes(i) || selected.some(tag => topic.pattern.test(tag)));
  const affinity = (tag: string) => interests.filter(topic => topic.pattern.test(tag)).length;
  return tagNames.map(tag => ({ tag, count: counts.get(tag) ?? 0 }))
    .filter(({ tag, count }) => !selected.includes(tag) && count > 0 && count < entries.length)
    .sort((a, b) => affinity(b.tag) - affinity(a.tag));
}

export function intentFilters(intent: SearchIntent, entries: IndexedProgram[]) {
  const { region, district, stage, status, topic } = intent;
  const branch = topics.findIndex(t => t.label === topic);
  const keywords = intent.keywords.map(word => word.trim()).filter(word => normalize(word).length);
  if (district && !entries.some(p => regionsOf(p).includes(region) && p.district === district)) {
    throw new Error("해당 시·군·구를 찾지 못했습니다. 시·도 이름과 함께 적어 주세요.");
  }
  return {
    ...initial, region, district, stage, status, keywords,
    topics: branch >= 0 ? [branch] : [],
    recommended: true,
  };
}

export function filterCatalog(entries: Entry[], filters: typeof initial, saved: number[]) {
  const { region, district, stage, status, query, includeWider, savedOnly } = filters;
  const words = query.trim().split(/\s+/).map(normalize).filter(Boolean);
  const step = stepOf(filters.step);
  const counts = topics.map(() => 0);
  const matches = new Map<number, string[]>();
  const candidates = entries.filter(p => {
    if (savedOnly && !saved.includes(p.id)) return false;
    if (region && !regionsOf(p).includes(region) && !(includeWider && p.region === "전국")) return false;
    if (district && district !== p.district && !(includeWider && !p.district)) return false;
    if (stage && !p.stage.includes(stage.replace("창업", ""))) return false;
    if (status && p.status !== status) return false;
    if (step && !inStep(p, step, filters.local)) return false;
    if (!words.every(word => p.search.includes(word))) return false;
    if (!filters.topics.every(i => p.links.includes(i))) return false;
    if (filters.recommended && filters.keywords.length) {
      const found = filters.keywords.filter(word => p.search.includes(normalize(word)));
      if (!found.length && !filters.topics.length) return false;
      matches.set(p.id, found);
    }
    return true;
  });
  // Keep broad topic matches only when no announcement mentions a specific term.
  const exact = filters.recommended ? candidates.filter(p => matches.get(p.id)?.length) : [];
  const pool = exact.length ? exact : candidates;
  const results = filters.tags.length ? pool.filter(p => filters.tags.every(tag => p.tags.includes(tag))) : pool;
  results.forEach(p => p.links.forEach(i => counts[i]++));
  // Preserve the existing schedule order for equally relevant results.
  if (filters.recommended) {
    const score = (entry: Entry) => {
      const terms = matches.get(entry.id)?.length ?? 0;
      const local = entry.district && entry.district === district ? 2 : Number(regionsOf(entry).includes(region));
      return terms * 4 + local + (entry.status === "접수 중" ? 3 : 0);
    };
    results.sort((a, b) => Number(a.status === "마감") - Number(b.status === "마감") || score(b) - score(a));
  }
  // 단계의 핵심 사업을 정해 둔 순서대로 맨 앞에
  if (step && !filters.recommended) {
    const core = coreOf(step, filters.local);
    const rank = (p: Entry) => core.includes(p.id) ? core.indexOf(p.id) : core.length;
    results.sort((a, b) => rank(a) - rank(b));
  }
  return { results, counts, matches };
}
