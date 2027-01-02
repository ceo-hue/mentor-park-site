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

export const firmId = (f: Firm) => "investor:" + f.id;
export const firmHref = (f: Firm) => firmPath(f.id);
/** 그 투자사가 지금 운영하는 것. 지난 공고는 뺀다 */
export const ownOf = (r: FirmRow) => { const own = [...r.items.filter(i => i.status !== "마감").map(i => i.title), ...r.services.map(x => x.title)]; return own.length ? own[0] + (own.length > 1 ? ` 외 ${own.length - 1}` : "") : ""; };
export const focusOf = (r: FirmRow) => r.sectors.slice(0, 3).join(" · ") || "분야 미확인";
