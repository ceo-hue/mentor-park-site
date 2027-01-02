import type { Firm } from "../../support/investors/finder";
import type { Benefit } from "../benefits";
import type { Origin } from "../origin-list";

/** 지원사업의 테마. 12가지 지원 종류를 빠짐없이 나눠 담는다. 그림은 public/planet의 물건 */
export const themes: { id: string; name: string; of: Benefit[]; art: string }[] = [
  { id: "training", name: "교육·상담", of: ["training"], art: "education-cap" },
  { id: "space", name: "입주 공간", of: ["space"], art: "office" },
  { id: "biz", name: "사업화", of: ["biz"], art: "business-rocket" },
  { id: "grant", name: "지원금·비용", of: ["grant"], art: "grant-money" },
  { id: "market", name: "판로·홍보", of: ["market"], art: "promotion-bag" },
  { id: "investment", name: "투자·IR", of: ["investment"], art: "invest" },
  { id: "loan", name: "융자·보증", of: ["loan"], art: "guarantee-shield" },
  { id: "global", name: "해외 진출", of: ["global"], art: "global-flight" },
  { id: "tech", name: "기술·제작", of: ["tech"], art: "prototyping-printer" },
  { id: "event", name: "행사·교류", of: ["event"], art: "network-ticket" },
  { id: "people", name: "인력·기타", of: ["people", "other"], art: "hiring-briefcase" },
];
export const inTheme = (id: string) => { const of = themes.find(t => t.id === id)?.of; return (offers: ReadonlySet<Benefit>) => !of || of.some(b => offers.has(b)); };

/** 공고의 그림. 이름에 분명한 주제가 있으면 그 물건을, 없으면 지원 종류의 물건을 쓴다 */
const sure: [RegExp, string][] = [
  [/특허|지식\s*재산|상표|디자인권|(?<![A-Z])IP(?![A-Z])/, "ip-bulb"], [/경진\s*대회|공모전|챌린지|어워드|해커톤|경연/, "competition-trophy"],
];
const likely: [RegExp, string][] = [
  [/데모\s*데이|피칭|(?<![A-Z])IR(?![A-Z])/, "pitch-stage"], [/세무|회계|노무/, "tax-calculator"], [/리모델링|환경\s*개선|간판|인테리어/, "shop-roller"],
  [/점포|매장|상점|상권|전통\s*시장|골목/, "local-store"], [/브랜딩|브랜드|홍보|마케팅|광고/, "branding-megaphone"], [/온라인|이러닝|웨비나|비대면/, "online-laptop"],
  [/(?<![A-Z])(?:AI|AX|DX|ICT|SW)(?![A-Z])|인공지능|디지털|스마트|데이터|반도체/, "digital-chip"], [/R&D|연구|실증|바이오/, "research-flask"],
];
const firm = new Set<Benefit>(["space", "loan", "global", "investment"]);
export function iconOf(title: string, type: Benefit) {
  const word = (list: [RegExp, string][]) => list.find(([w]) => w.test(title))?.[1];
  return word(sure) ?? (firm.has(type) ? undefined : word(likely)) ?? themes.find(t => t.of.includes(type))!.art;
}
/** 커뮤니티 게시판과 멘토 분야의 그림 */
export const boardArt: Record<string, string> = { "고민": "concerns-yarn", "경험담": "stories-diary", "지원사업": "support-search", "자유": "chat-coffee", "만든 것": "makers-blocks" };
export const fieldArt: Record<string, string> = { "사업계획서": "write", "투자·IR": "pitch-stage", "기술·제품": "digital-chip", "마케팅·브랜딩": "branding-megaphone", "고객 검증·PMF": "pmf-compass", "창업 보육·컨설팅": "incubation-sprout" };
/** 공고를 받아 오는 기관의 그림. 기관이 돕는 일의 물건 */
export const originArt: Record<Origin, string> = { kstartup: "business-rocket", mss: "hiring-briefcase", sbiz24: "local-store", fanfan: "promotion-bag", kocca: "makers-blocks", msit: "research-flask", other: "write" };
/** 투자사의 갈래. 한 곳이 여러 갈래일 수 있다 */
export type Branch = "lips" | "tips" | "ac" | "vc" | "lab" | "program" | "service";
export const branches: { id: Branch; name: string; art: string }[] = [
  { id: "lips", name: "립스", art: "local-store" }, { id: "tips", name: "팁스", art: "business-rocket" },
  { id: "ac", name: "AC", art: "incubation-sprout" }, { id: "vc", name: "VC", art: "grant-money" },
  { id: "lab", name: "기술지주", art: "research-flask" }, { id: "program", name: "프로그램", art: "pitch-stage" }, { id: "service", name: "서비스", art: "online-laptop" },
];
export const branchesOf = (f: Pick<Firm, "name" | "kinds" | "lips">) => branches.filter(b => b.id === "lips" ? f.lips : b.id === "lab" ? /기술지주/.test(f.name) : (f.kinds as string[]).includes(b.id));

/** 투자 분야와 창업 공간 유형의 그림 */
export const sectorArt: Record<string, string> = { "AI·소프트웨어": "digital-chip", "바이오·헬스": "research-flask", "제조·소재·부품": "prototyping-printer", "에너지·환경": "incubation-sprout", "콘텐츠·문화": "makers-blocks",
  "모빌리티·우주": "business-rocket", "농식품·해양": "local-store", "소비재·커머스": "promotion-bag", "소셜임팩트": "pmf-compass" };
export const centerArt: Record<string, string> = { "창업보육센터": "incubation-sprout", "1인창조기업지원센터": "online-laptop", "창조경제혁신센터": "business-rocket", "중장년기술창업센터": "hiring-briefcase", "여성기업종합지원센터": "local-store", "기타": "guarantee-shield" };

/** 센터의 그림. 이름에 분야가 드러나면 그 물건을, 없으면 유형의 물건을 쓴다 */
const centerWords: [RegExp, string][] = [
  [/바이오|의료|생명|헬스|한방|제약/, "research-flask"], [/콘텐츠|문화|디자인|게임|영상|미디어|예술/, "makers-blocks"], [/농수산|농업|식품|해양|수산|소상공인|패션|섬유|뷰티/, "local-store"],
  [/(?<![A-Z])(?:IT|ICT|SW|AI)(?![A-Z])|정보|소프트웨어|디지털|전자|로봇/, "digital-chip"], [/테크노파크|과학산업|산업진흥|기계|부품|소재|세라믹/, "prototyping-printer"], [/대학|폴리텍|과학기술원/, "education-cap"],
];
export const centerIcon = (name: string, kind: string) => centerWords.find(([w]) => w.test(name))?.[1] ?? centerArt[kind];

/** 같은 그림이 나란히 서지 않게 차례를 조금 바꾼다 */
export function vary<T>(rows: T[], art: (row: T) => string, count: number) {
  const pool = rows.map(row => ({ row, art: art(row) })), out: typeof pool = [];
  while (pool.length && out.length < count) {
    const near = pool.slice(0, 8), [one, two] = [out.at(-1)?.art, out.at(-2)?.art];
    const i = near.findIndex(r => r.art !== one && r.art !== two), j = i < 0 ? near.findIndex(r => r.art !== one) : i;
    out.push(...pool.splice(Math.max(0, j), 1));
  }
  return out.map(r => r.row);
}
