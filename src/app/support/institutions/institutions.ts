/** 지원 기관 795곳 · 시·군·구 창업 창구 230곳 (public/support/institutions.json, 통합마스터 v3.2) */
export type Institution = {
  id: number; name: string; cat?: string; sub?: string; forms?: string[]; stages?: string[]; region?: string;
  district?: string; rep?: string; parent?: string; place?: string; tel?: string; home?: string; addr?: string; programs?: number;
};
export type Local = {
  region: string; district: string; upper?: string; programs?: number; tel?: string; desk?: string; home?: string; addr?: string; hub?: string;
};
export type Directory = { meta: { built: string; source: string }; institutions: Institution[]; local: Local[] };

/** 이름 비교용: 괄호 속 부서·약칭, 법인 표기, 띄어쓰기를 뗀다 ("창업진흥원 (지역전략실)" = "창업진흥원") */
export function instKey(name = "") {
  let n = name.replace(/（/g, "(").replace(/）/g, ")");
  // 괄호 안의 괄호까지 안쪽부터 지운다: "정보통신산업진흥원 ((재)글로벌디지털혁신네트워크)"
  for (let before = ""; before !== n;) { before = n; n = n.replace(/\([^()]*\)/g, ""); }
  return n.replace(/주식회사|재단법인|사단법인|유한회사|㈜/g, "").replace(/[\s·.,()\-/]/g, "").toLowerCase();
}

export type Index = { byKey: Map<string, Institution>; keys: [string, Institution][] };
export function indexOf(list: Institution[]): Index {
  const byKey = new Map<string, Institution>();
  for (const i of list) if (!byKey.has(instKey(i.name))) byKey.set(instKey(i.name), i);
  return { byKey, keys: [...byKey.entries()] };
}

/** 공고의 주관·수행 기관 이름으로 기관을 찾는다. 같은 이름이 없으면 한쪽이 다른 쪽을 품는 이름 (4자 이상, 같은 지역 먼저) */
export function findInstitution(name: string, ix: Index, region = ""): Institution | undefined {
  const k = instKey(name);
  if (k.length < 3) return undefined;
  const exact = ix.byKey.get(k);
  if (exact) return exact;
  if (k.length < 4) return undefined;
  // 공고 이름이 기관 이름 안에 들면 5자 이상일 때만 ("전라남도" ≠ 전라남도 광양시청),
  // 기관 이름이 공고 이름 안에 들면 맨 앞에 올 때만 ("서울경제진흥원/창업팀" = 서울경제진흥원, "경남벤처기업협회" ≠ 벤처기업협회)
  const near = ix.keys.filter(([key]) => key.length >= 4 && (k.length >= 5 && key.includes(k) || k.startsWith(key)));
  if (!near.length) return undefined;
  const local = near.filter(([, i]) => i.region === region);
  // 가장 비슷한 길이의 이름 (짧은 이름이 긴 이름 안에 우연히 든 경우를 피함)
  return (local.length ? local : near).sort(([a], [b]) => Math.abs(a.length - k.length) - Math.abs(b.length - k.length))[0][1];
}

/** "대구 서구" → 서구. 시·도가 같은 시·군·구 창구 */
export function localOf(region: string, district: string, list: Local[]) {
  if (!region || !district) return undefined;
  const d = district.split(" ").pop();
  return list.find(l => l.region === region && l.district.split(" ").pop() === d);
}

/** 지역(과 시·군·구)의 지원 기관: 같은 시·군·구 먼저, 그다음 사업이 많은 곳. 검색어가 있으면 이름·시설·분류에서 */
export function nearby(list: Institution[], region: string, district: string, query = "") {
  const q = query.replace(/\s+/g, "").toLowerCase();
  if (!region && q.length < 2) return [];
  const d = district.split(" ").pop() ?? "";
  const named = (i: Institution) => [i.name, i.place, i.cat, i.sub].some(v => v?.replace(/\s+/g, "").toLowerCase().includes(q));
  return list.filter(i => q.length >= 2
      ? named(i) && (!region || i.region === region || i.region === "전국")
      : i.region === region)
    .sort((a, b) => Number(!!d && b.district === d) - Number(!!d && a.district === d)
      || Number(b.region === region) - Number(a.region === region)
      || (b.programs ?? 0) - (a.programs ?? 0) || a.name.localeCompare(b.name, "ko"));
}

/** 전화 칸에 여러 번호가 "/"로 묶여 있다: 첫 번호로 바로 걸 수 있게 */
export function firstTel(tel = "") {
  const m = tel.match(/(?:0\d{1,2}|1\d{3})-\d{3,4}(?:-\d{4})?/);
  return m ? m[0].replace(/-/g, "") : "";
}

let cache: Promise<Directory | null> | undefined;
export function loadDirectory() {
  cache ??= fetch("/support/institutions.json").then(r => r.ok ? r.json() as Promise<Directory> : null).catch(() => null);
  return cache;
}
