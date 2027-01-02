import { initial, order, searchText, sinceOf, type Firm } from "../support/investors/finder";
import { offerWeight, type Offer } from "../support/investors/offers";
import { opportunities, sectorsOf, stageOf, type ProgramIndex } from "../support/investors/profile";

/** 투자사마다 운영하는 것을 잇고, 운영하는 것이 보이는 곳부터 놓는다. 서버의 첫 목록과 화면이 같은 차례를 쓴다 */
export const firmRows = (firms: Firm[], index: ProgramIndex, services: Offer[], built: string) => order(firms, initial, sinceOf(built)).map(f => {
  const items = opportunities(f, index), own = services.filter(x => x.firm === f), stage = stageOf(f), sectors = sectorsOf(f);
  const text = [searchText(f), stage.label, ...items.map(i => i.title), ...own.map(x => x.title)].join(" ").replace(/\s/g, "").toLowerCase();
  return { f, items, services: own, stage, sectors, text, weight: offerWeight(f, items, own) };
}).sort((a, b) => b.weight - a.weight);
