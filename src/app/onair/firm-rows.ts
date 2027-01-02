import { initial, order, searchText, sinceOf, type Firm } from "../support/investors/finder";
import { offerWeight, type Offer } from "../support/investors/offers";
import { opportunities, sectorsOf, stageOf, type Opportunity, type ProgramIndex } from "../support/investors/profile";
import { firmPath } from "./names";

export type FirmRow = { f: Firm; items: Opportunity[]; services: Offer[]; stage: { label: string; source: string; url?: string }; sectors: string[] };

/** 투자사마다 운영하는 것을 잇고, 운영하는 것이 보이는 곳부터 놓는다. 서버의 첫 목록과 화면이 같은 차례를 쓴다 */
export const firmRows = (firms: Firm[], index: ProgramIndex, services: Offer[], built: string) => order(firms, initial, sinceOf(built)).map(f => {
  const items = opportunities(f, index), own = services.filter(x => x.firm === f), stage = stageOf(f), sectors = sectorsOf(f);
  const text = [searchText(f), stage.label, ...items.map(i => i.title), ...own.map(x => x.title)].join(" ").replace(/\s/g, "").toLowerCase();
  return { f, items, services: own, stage, sectors, text, weight: offerWeight(f, items, own) };
}).sort((a, b) => b.weight - a.weight);

/** 투자사 화면의 줄. 투자사가 여는 것이 먼저 오고, 한 곳이 여러 갈래일 수 있다 */
export const branches = [
  { id: "program", name: "프로그램", by: "", unit: "건" }, { id: "service", name: "서비스", by: "", unit: "개" },
  { id: "lips", name: "립스", by: "LIPS 운영사", unit: "곳" }, { id: "tips", name: "팁스", by: "TIPS 운영사", unit: "곳" },
  { id: "ac", name: "AC", by: "액셀러레이터", unit: "곳" }, { id: "vc", name: "VC", by: "벤처캐피탈", unit: "곳" },
  { id: "lab", name: "기술지주", by: "대학 · 연구기관", unit: "곳" },
] as const;
export type Branch = (typeof branches)[number]["id"];
export const isBranch = (id?: string): id is Branch => branches.some(b => b.id === id);
export const inBranch = (f: Pick<Firm, "name" | "kinds" | "lips">, id: Branch) => id === "lips" ? !!f.lips : id === "lab" ? /기술지주/.test(f.name) : (f.kinds as string[]).includes(id);
export const branchText = (f: Firm) => branches.filter(b => inBranch(f, b.id)).map(b => b.name).join(" · ");

export const steps = ["창업 초기", "스케일업", "단계 미확인"] as const;
/** 고르기와 카드에 쓰는 투자 단계 */
export const stepOf = (r: FirmRow) => /시드|초기/.test(r.stage.label) ? "창업 초기" : r.stage.label === "스케일업" ? "스케일업" : "단계 미확인";

/** 여러 갈래에 드는 곳이 줄마다 맨 앞에 되풀이되지 않게, 위의 줄에서 보인 곳은 뒤로 보낸다 */
export function spread<T>(lists: T[][], size: number): { items: T[]; /** 위의 줄에서 아직 안 보인 곳 수 */ fresh: number }[] {
  const seen = new Set<T>();
  return lists.map(list => {
    const fresh = list.filter(x => !seen.has(x)), items = fresh.length === list.length ? list : [...fresh, ...list.filter(x => seen.has(x))];
    items.slice(0, size).forEach(x => seen.add(x));
    return { items, fresh: fresh.length };
  });
}

export const firmId = (f: Firm) => "investor:" + f.id;
export const firmHref = (f: Firm) => firmPath(f.id);
/** 그 투자사가 지금 운영하는 것. 지난 공고는 뺀다 */
export const ownOf = (r: FirmRow) => { const own = [...r.items.filter(i => i.status !== "마감").map(i => i.title), ...r.services.map(x => x.title)]; return own.length > 1 ? `${own[0]} 등 ${own.length}개 운영` : own[0] ?? ""; };
export const focusOf = (r: FirmRow) => r.sectors.slice(0, 3).join(" · ") || "분야 미확인";
