import { firmKey, type Extras, type Firm, type Ir, type Tool } from "./finder";
import type { Entry } from "../catalog";
import type { Place } from "../near";
import type { Opportunity } from "./profile";
import type { Seats } from "./seats";

/** 투자사가 여는 프로그램이나 서비스 하나 */
export type Offer = {
  id: string; title: string;
  /** 운영하는 곳. firm 이 없으면 우리 명단에 없는 해외 투자사 */
  by: string; firm?: Firm;
  badge: string; text: string; facts: [string, string][]; url: string;
  /** 검색에 쓰는 말 */
  words: string;
};

const squash = (text: string) => text.replace(/\s+/g, "").toLowerCase();
const host = (url = "") => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; } };
const orgOf = (t: Tool) => t.org.replace(/\(.*\)$/, "");
const wordsOf = (o: Omit<Offer, "words">): Offer => ({ ...o, words: squash([o.title, o.by, o.firm?.name, o.text, o.badge, ...o.facts.flat()].join(" ")) });

/** 투자사 명단에 투자 문의 창구를 잇는다 */
export const withIr = (firms: Firm[], extras: Extras | null) => extras?.ir ? firms.map(f => {
  const ir = extras.ir[firmKey(f.name)];
  return ir ? { ...f, ir } : f;
}) : firms;

/** 자리를 아는 투자사에 시·군·구를 잇는다 */
export const withSeats = (firms: Firm[], seats: Seats | null) => seats ? firms.map(f => seats[f.name] ? { ...f, seat: seats[f.name] } : f) : firms;
/** 투자사의 자리. 시·군·구를 모르면 시·도까지 */
export const seatOf = (f?: Firm): Place | undefined => f?.region ? { region: f.region, district: f.seat ?? "" } : undefined;
export const placeText = (f?: Firm) => f ? [f.region, f.seat].filter(Boolean).join(" ") || "지역 확인 전" : "해외";
export const isIn = (f: Firm | undefined, { region, district }: Place) => !region || f?.region === region && (!district || f.seat === district);
/** 지도에 세는 것: 운영하는 곳의 자리마다 하나 */
export const pinsOf = (list: { firm?: Firm }[]) => list.flatMap((x, id) => {
  const at = seatOf(x.firm);
  return at ? [{ id, name: x.firm!.name, links: [], ...at } as unknown as Entry] : [];
});

/** 서비스를 운영하는 투자사: 이름이 같거나, 그 투자사의 자체 서비스와 주소가 같은 곳 (DSC인베스트먼트 → 디에스씨인베스트먼트) */
export const ownerOf = (t: Tool, firms: Firm[]) => firms.find(f => firmKey(f.name) === firmKey(orgOf(t)))
  ?? firms.find(f => f.ir?.service && (f.ir.service.name === t.name || !!host(t.url) && host(f.ir.service.url) === host(t.url)));

/** 상시 창구 없이 회차별 공고로만 모집하는 곳은 투자 문의로 안내하지 않는다 */
export const contactOf = (f: Firm): Ir | undefined => f.ir?.url && !/상시 접수 양식은 없고|회차별/.test(f.ir.summary) ? f.ir : undefined;

export function serviceOffers(tools: Tool[], firms: Firm[]): Offer[] {
  return tools.map(t => wordsOf({
    id: "s:" + encodeURIComponent(t.name), title: t.name, by: orgOf(t), firm: t.group === "domestic" ? ownerOf(t, firms) : undefined,
    badge: [t.group === "global" && "해외", t.free && "무료"].filter(Boolean).join(" · "), text: t.desc, facts: [], url: t.url,
  }));
}

const rank: Partial<Record<Opportunity["status"], number>> = { "접수 중": 0, "프로그램 소개": 1, "접수 예정": 2, "수시 공고": 3, "운영 사례": 4, "일정 확인": 5 };
/** 지난 공고를 뺀 프로그램. 한 투자사가 앞을 다 채우지 않도록 번갈아 놓는다 */
export function programOffers(rows: { f: Firm; items: Opportunity[] }[]): Offer[] {
  return rows.flatMap(({ f, items }) => {
    const turns: Record<number, number> = {};
    return items.flatMap(p => {
      const r = rank[p.status];
      if (r === undefined) return [];
      const turn = turns[r] = (turns[r] ?? -1) + 1;
      return [{ r, turn, offer: wordsOf({
        id: `p:${f.id}:${encodeURIComponent(p.url + p.title)}`, title: p.title, by: f.name, firm: f,
        badge: p.status === "프로그램 소개" ? "" : p.status, text: p.summary,
        facts: ([["대상", p.target], ["공고 일정", p.period]] as const).filter(x => x[1]) as [string, string][], url: p.url,
      }) }];
    });
  }).sort((a, b) => a.r - b.r || a.turn - b.turn).map(x => x.offer);
}

/** 운영하는 것이 보이는 투자사를 앞에: 자체 프로그램과 서비스, 연계 공고, 투자 문의 창구 */
export const offerWeight = (f: Firm, items: Opportunity[], services: Offer[]) =>
  (items.some(i => i.status === "프로그램 소개" || i.status === "운영 사례") ? 2 : 0) + (services.length ? 2 : 0)
  + (items.some(i => rank[i.status] !== undefined) ? 1 : 0) + (contactOf(f) ? 1 : 0);
