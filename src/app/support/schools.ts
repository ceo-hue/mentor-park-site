import { foldSeries, regionsOf, type Entry, type initial } from "./catalog";

/** 대학과 대학이 맡은 창업 지원 (public/support/universities.json, scripts/build-universities.py) */
export type School = {
  /** 공고 번호와 겹치지 않게 음수 */
  id: number; name: string; region: string; district: string; runs: Role[]; place?: string[]; tel?: string; home?: string;
  /** 지원 기관 자료(institutions.json)의 번호들 */
  insts?: number[];
};
export type Role = "center" | "early" | "pre" | "leap" | "campus" | "bi" | "maker" | "senior" | "solo" | "fund";

/** 맡은 지원: 이름, 전국 공고, 지원 분야(catalog.ts 의 topics 차례). year 는 명단을 확인한 해 */
export const roles: Record<Role, { label: string; give: string; links: number[]; year?: number; notice?: number; kind?: string }> = {
  center: { label: "창업중심대학", give: "사업화 자금 · 성장 프로그램", links: [0, 4], year: 2026, notice: 1447 },
  early: { label: "초기창업패키지", give: "사업화 자금 · 멘토링", links: [0, 4], year: 2026, notice: 1419 },
  pre: { label: "예비창업패키지", give: "사업화 자금 · 멘토링", links: [0, 4], year: 2026 },
  leap: { label: "창업도약패키지", give: "사업화 자금 · 성장 프로그램", links: [0, 4], year: 2026, notice: 1420 },
  campus: { label: "서울 캠퍼스타운", give: "입주 공간 · 창업 교육", links: [2, 4], year: 2026 },
  bi: { label: "창업보육센터", give: "입주 공간 · 멘토링", links: [2, 4] },
  maker: { label: "메이커스페이스", give: "시제품 제작 · 장비", links: [1] },
  senior: { label: "중장년 기술창업센터", give: "입주 공간 · 창업 교육", links: [2, 4] },
  solo: { label: "1인 창조기업 지원센터", give: "사무 공간 · 전문가 상담", links: [2, 4] },
  fund: { label: "기술지주회사", give: "대학 기술 창업 투자", links: [3], kind: "투자" },
};

const squeeze = (text: string) => text.normalize("NFKC").replace(/\s/g, "");
/** 공고에 적히는 이름들: "고려대학교" · "고려대", "울산과학기술원" · "UNIST" */
function namesOf(school: School) {
  const [, main, short] = squeeze(school.name).match(/^([^(]+)(?:\((.+)\))?$/)!;
  return [main, ...short ? [short] : [], ...main.endsWith("대학교") ? [main.slice(0, -2)] : []];
}

/** 공고의 수행·주관기관 이름에서 대학을 찾는다. "남서울대학교"에서 서울대학교를 찾지 않게 앞 글자까지 본다 */
export function schoolFinder(schools: School[]) {
  const names = schools.flatMap(school => namesOf(school).map(name => ({ school, name }))).sort((a, b) => b.name.length - a.name.length);
  return (text: string) => {
    const clean = squeeze(text);
    return names.find(({ name }) => {
      for (let at = clean.indexOf(name); at >= 0; at = clean.indexOf(name, at + 1)) {
        const before = clean.slice(0, at), after = clean.slice(at + name.length);
        if (/(^|[^가-힣A-Za-z]|국립)$/.test(before) && !(name.endsWith("대") && after.startsWith("학"))) return true;
      }
      return false;
    })?.school;
  };
}

export type Campus = School & { /** 대학이 직접 내는 사업 (지난 사업은 뒤에) */ notices: Entry[]; links: number[]; /** 맡은 지원과 모집 중이거나 예정인 사업의 수 */ count: number };
/** 대학마다 직접 내는 공고를 잇는다 */
export function campusesOf(schools: School[], entries: Entry[]): Campus[] {
  const find = schoolFinder(schools), own = new Map<number, Entry[]>();
  if (schools.length) for (const p of entries) {
    const school = find(p.agency) ?? find(p.host);
    if (school) own.set(school.id, [...own.get(school.id) ?? [], p]);
  }
  return schools.map(school => {
    const notices = foldSeries(own.get(school.id) ?? []).sort((a, b) => Number(a.status === "마감") - Number(b.status === "마감"));
    const live = notices.filter(p => p.status !== "마감");
    return { ...school, notices, count: school.runs.length + live.length,
      links: [...new Set([...school.runs.flatMap(r => roles[r].links), ...live.flatMap(p => p.links)])] };
  });
}

/** 지금 조건에서 보여 줄 대학. 모집 상태 · 추천 키워드 · 관심사업은 공고에만 있는 조건이라 대학은 쉰다 */
export function campusesIn(campuses: Campus[], filters: typeof initial) {
  if (filters.savedOnly || filters.status || filters.stage || filters.recommended || filters.tags.length || filters.cell || filters.region === "전국") return [];
  const words = filters.query.trim().split(/\s+/).map(w => squeeze(w).toLowerCase()).filter(Boolean);
  return campuses.filter(c => {
    if (!c.count || filters.region && c.region !== filters.region || filters.district && c.district !== filters.district) return false;
    if (!filters.topics.every(i => c.links.includes(i))) return false;
    const text = squeeze(["대학", c.region, c.district, ...namesOf(c), ...c.runs.map(r => roles[r].label), ...c.place ?? []].join("|")).toLowerCase();
    return words.every(word => text.includes(word));
  }).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "ko"));
}

/** 이 전국 사업을 맡은 대학 */
export const hostsOf = (entry: Entry, campuses: Campus[]) => {
  const role = (Object.keys(roles) as Role[]).find(r => roles[r].notice === entry.id);
  return role && { year: roles[role].year, list: campuses.filter(c => c.runs.includes(role)) };
};
/** 이 공고를 직접 내는 대학 */
export const runnerOf = (entry: Entry, campuses: Campus[]) => campuses.find(c => c.notices.some(p => p.id === entry.id || !!p.series && p.series === entry.series));

let cache: Promise<School[]> | undefined;
/** 대학 자료가 없어도 공고 찾기는 그대로 쓴다 */
export function loadSchools() {
  cache ??= fetch("/support/universities.json").then(r => { if (!r.ok) throw Error(); return r.json() as Promise<School[]>; })
    .catch(() => { cache = undefined; return []; });
  return cache;
}
