/** Pure filtering and ordering for the investor finder. */
export type Kind = "tips" | "ac" | "vc";
export type Fund = { name: string; date: string; size: number; joint?: boolean };
export type Firm = {
  id: number; name: string; kinds: Kind[]; region?: string; home?: string; focus?: string;
  fields?: string[]; early?: boolean; ac?: string;
  vc?: {
    type: string; live: number; total: number; liveSize: number; latest: string;
    early: boolean; local: boolean; women: boolean; recent: Fund[];
  };
};
export type Source = { kind: Kind; name: string; date: string; url: string };
export type Data = { meta: { built: string; sources: Source[] }; firms: Firm[] };

export const kinds: { id: Kind; label: string; hint: string }[] = [
  { id: "tips", label: "TIPS 운영사", hint: "먼저 투자하고 정부 R&D 지원을 함께 연결해요" },
  { id: "ac", label: "액셀러레이터", hint: "초기 창업기업을 보육하고 투자해요" },
  { id: "vc", label: "벤처캐피탈", hint: "펀드를 만들어 성장 단계 기업에 투자해요" },
];
export const kindLabel = Object.fromEntries(kinds.map(k => [k.id, k.label])) as Record<Kind, string>;
export const fields = ["AI·소프트웨어", "바이오·헬스", "제조·소재·부품", "에너지·환경", "콘텐츠·문화",
  "모빌리티·우주", "농식품·해양", "소비재·커머스", "소셜임팩트"];
export const regions = ["서울", "경기", "인천", "강원", "대전", "세종", "충북", "충남", "광주", "전북", "전남",
  "대구", "경북", "부산", "울산", "경남", "제주"];
export const sorts = ["추천순", "최근 펀드순", "운용 규모순", "이름순"] as const;
export const flags = [
  { key: "early", label: "초기 기업 투자" },
  { key: "local", label: "지방 투자 펀드" },
  { key: "women", label: "여성기업 펀드" },
  { key: "recent", label: "최근 2년 새 펀드" },
] as const;

export type Filters = {
  query: string; kind: Kind | ""; field: string; region: string; sort: typeof sorts[number];
  early: boolean; local: boolean; women: boolean; recent: boolean;
};
export const initial: Filters = {
  query: "", kind: "", field: "", region: "", sort: "추천순", early: false, local: false, women: false, recent: false,
};

const squash = (text: string) => text.replace(/\s+/g, "").toLowerCase();
/** Funds formed in the two years before the data was built count as recent. */
export const sinceOf = (built: string) => `${Number(built.slice(0, 4)) - 2}${built.slice(4, 7)}`;
export const searchText = (f: Firm) => squash([f.name, f.focus, f.region, ...(f.fields ?? []), f.vc?.type,
  ...(f.vc?.recent ?? []).map(r => r.name)].join(" "));

/** Every filter applies except `skip`, so a control can count what choosing each of its options would show. */
export function matches(f: Firm, x: Filters, since: string, text: string, skip?: "kind" | "field" | "region") {
  if (skip !== "kind" && x.kind && !f.kinds.includes(x.kind)) return false;
  if (skip !== "field" && x.field && !f.fields?.some(v => v === x.field || v === "전분야")) return false;
  if (skip !== "region" && x.region && f.region !== x.region) return false;
  if (x.early && !f.early) return false;
  if (x.local && !f.vc?.local) return false;
  if (x.women && !f.vc?.women) return false;
  if (x.recent && !(f.vc && f.vc.latest >= since)) return false;
  return !x.query.trim() || text.includes(squash(x.query));
}

function score(f: Firm, x: Filters, since: string) {
  return (x.field && f.fields?.includes(x.field) ? 4 : 0) + f.kinds.length + (f.vc?.live ? 1 : 0)
    + (f.vc && f.vc.latest >= since ? 1 : 0) + (f.home ? .5 : 0);
}

export function order(list: Firm[], x: Filters, since: string) {
  const byName = (a: Firm, b: Firm) => a.name.localeCompare(b.name, "ko");
  const compare: Record<Filters["sort"], (a: Firm, b: Firm) => number> = {
    추천순: (a, b) => score(b, x, since) - score(a, x, since) || byName(a, b),
    "최근 펀드순": (a, b) => (b.vc?.latest ?? "").localeCompare(a.vc?.latest ?? "") || byName(a, b),
    "운용 규모순": (a, b) => (b.vc?.liveSize ?? -1) - (a.vc?.liveSize ?? -1) || byName(a, b),
    이름순: byName,
  };
  return [...list].sort(compare[x.sort]);
}

export function money(eok: number) {
  return eok < 1 ? "1억원 미만" : `${eok.toLocaleString("ko-KR")}억원`;
}

export function fromParams(search: string): Filters | null {
  const params = new URLSearchParams(search);
  const next = { ...initial };
  const region = params.get("region"), field = params.get("field"), kind = params.get("kind"), query = params.get("q");
  if (region && regions.includes(region)) next.region = region;
  if (field && fields.includes(field)) next.field = field;
  if (kind && kind in kindLabel) next.kind = kind as Kind;
  if (query) next.query = query.slice(0, 40);
  return JSON.stringify(next) === JSON.stringify(initial) ? null : next;
}
