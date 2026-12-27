import type { Entry, Program } from "./catalog";
import { tagsOf } from "./tags";
import type { Fits } from "./plan";

/**
 * 관계 자료 (public/support/roles.json, scripts/build-roles.py): 사업 → 주관기관 · 운영사, 기관 → 유형 · 같은 이름, 사업 → 다른 이름.
 * 주관기관은 사업을 맡은 곳, 운영사는 창업자를 실제로 만나는 곳이다. 모든 사업에 두 칸이 있고, 모르는 칸은 비워 둔다.
 */
export const orgTypes = ["대학", "창조경제혁신센터", "테크노파크", "진흥원·공공기관", "정부·지자체", "협회·단체", "투자사", "민간 운영사"] as const;
export type OrgType = typeof orgTypes[number];
export type Org = { id: number; name: string; type: OrgType; /** 지원 기관 자료의 번호, 대학은 음수 */ site?: number; firm?: number | string; region?: string; district?: string; home?: string; alias?: string[]; /** 기술지주회사가 딸린 대학 */ parent?: number };
/** 어떻게 알았나: 공고에 적힘 · 공고문을 읽음 · 문의처 · 발표 명단 · 주관기관이 직접 · 지난 공고 */
type By = "notice" | "read" | "contact" | "list" | "self" | "past";
type Raw = { org: number; by: By; lead?: number; place?: string; part?: string; year?: string; url?: string };
export type Relations = { orgs: Org[]; names: Record<string, string[]>; programs: Record<string, { lead?: number; runs: Raw[]; place?: string; open?: 1 }> };
export type Run = Omit<Raw, "org" | "lead"> & { org: Org; lead?: Org };
export type Role = { lead?: Org; runs: Run[]; /** 시설 이름만 아는 사업 */ place?: string; /** 운영사를 공모로 뽑는 사업 */ open?: boolean };

/** 이름 비교용: 괄호 속 말, 법인 표기, 띄어쓰기를 뗀다 */
export const orgKey = (name: string) => {
  let n = name;
  for (let before = ""; before !== n;) { before = n; n = n.replace(/[(（][^()（）]*[)）]/g, ""); }
  return n.replace(/주식회사|재단법인|사단법인|유한회사|㈜/g, "").replace(/[\s·ㆍ‧.,()\-/&]/g, "").toLowerCase();
};

export type Graph = {
  roleOf: (p: Program) => Role; namesOf: (p: Program) => string[] | undefined;
  /** 적은 말이 가리키는 기관들. loose 면 이름의 앞이나 뒤만 적은 것도 */
  orgsOf: (word: string, loose?: boolean) => Org[];
};

export function graphOf({ orgs, names, programs }: Relations): Graph {
  const byId = new Map(orgs.map(o => [o.id, o])), byKey = new Map<string, Org[]>();
  const put = (key: string, org: Org) => { const kept = byKey.get(key); if (!kept) byKey.set(key, [org]); else if (!kept.includes(org)) kept.push(org); };
  // 지자체 이름은 지역으로 읽는다. 여기서는 부처와 그 밖의 기관만
  const named = orgs.filter(o => !(o.type === "정부·지자체" && o.district));
  const wide = named.filter(o => !(o.type === "정부·지자체" && o.region && o.region !== "전국" && /(시|도)$/.test(o.name)));
  for (const o of wide) {
    const key = orgKey(o.name);
    put(key, o);
    if (key.endsWith("대학교")) put(key.slice(0, -2), o);
    for (const a of o.alias ?? []) put(orgKey(a), o);
    const place = o.type === "창조경제혁신센터" ? key.replace("창조경제혁신센터", "") : o.type === "테크노파크" ? key.replace("테크노파크", "") : "";
    if (place) for (const tail of o.type === "테크노파크" ? ["tp"] : ["혁신센터", "창경센터", "창경"]) put(place + tail, o);
    if (key.endsWith("신용보증재단")) put(key.replace("신용보증재단", "신보"), o);
  }
  // "한양대"는 한양대학교와 그 기술지주회사
  for (const o of wide) if (o.parent) { const up = byId.get(o.parent)!, key = orgKey(up.name); for (const k of [key, key.slice(0, -2), ...(up.alias ?? []).map(orgKey)]) if (byKey.get(k)?.includes(up)) put(k, o); }
  const keys = wide.map(o => [orgKey(o.name), o] as const).filter(([k]) => k.length > 2);
  const all = orgs.map(o => [orgKey(o.name), o] as const).filter(([k]) => k.length > 3).sort((a, b) => b[0].length - a[0].length);
  const orgsOf: Graph["orgsOf"] = (word, loose) => {
    const key = orgKey(word);
    if (key.length < 2) return [];
    const exact = byKey.get(key);
    if (exact || !loose || key.length < 3) return exact ?? [];
    const near = keys.filter(([k]) => k.startsWith(key) || key.length > 4 && k.endsWith(key)).map(([, o]) => o);
    // 여러 곳이 함께 쓰는 앞말("한국")은 기관 이름이 아니다. 뒷말이 같은 기관("신용보증재단")은 모두 뜻한다
    return near.length < 4 || near.every(o => orgKey(o.name).endsWith(key)) ? near : [];
  };
  /** 새로 수집한 공고는 아직 관계 자료에 없다: 적힌 이름이 아는 기관으로 시작할 때만 잇는다 */
  const read = (text: string) => text.split(/[/,·]/).flatMap(part => {
    const key = orgKey(part), found = key && (byKey.get(key)?.[0] ?? all.find(([k]) => key.startsWith(k))?.[1]);
    return found ? [found] : [];
  });
  return {
    orgsOf, namesOf: p => names[p.id],
    roleOf(p) {
      const known = programs[p.id];
      if (!known) return { lead: read(p.host)[0], runs: [...new Set(read(p.agency))].map(org => ({ org, by: "notice" as const })) };
      return { lead: byId.get(known.lead!), place: known.place, open: !!known.open,
        runs: known.runs.flatMap(r => { const org = byId.get(r.org); return org ? [{ ...r, org, lead: r.lead ? byId.get(r.lead) : undefined }] : []; }) };
    },
  };
}

/** 사업마다 주관기관 · 운영사 · 다른 이름 · 해시태그를 붙인다. 자료를 아직 못 받았으면 있는 것만 */
export const link = <T extends Program & { links: number[]; tags: string[] }>(programs: T[], graph?: Graph, fits: Fits = {}): T[] => programs.map(p => {
  const role = graph?.roleOf(p), also = graph?.namesOf(p);
  return { ...p, role, also, tags: tagsOf(p, fits[p.id], role) };
});

/** 상세와 목록에 적는 근거 */
export const proof = (run: Run) => run.by === "list" ? `${run.year ?? ""}년 명단` : run.by === "past" ? "지난 공고" : run.by === "contact" ? "문의처" : "";
/** 목록 한 줄에 적는 운영사 */
export function runnerLine({ role }: Entry) {
  if (!role) return "";
  const names = [...new Set(role.runs.map(r => r.org.name))];
  return names.length > 3 ? `운영사 ${names.length.toLocaleString("ko-KR")}곳` : names.length ? `운영 ${names.join(" · ")}` : role.open ? "운영사 모집 중" : "";
}

let cache: Promise<Graph | undefined> | undefined;
/** 관계 자료가 없어도 검색은 그대로 쓴다 */
export function loadGraph() {
  cache ??= fetch("/support/roles.json").then(r => { if (!r.ok) throw Error(); return r.json(); }).then(graphOf).catch(() => { cache = undefined; return undefined; });
  return cache;
}
