import type { Space } from "@/lib/support/spaces";
import { fields, money } from "../support/investors/finder";
import { placeText, type Offer } from "../support/investors/offers";
import { kindOf, sizeText, spaceName, wonText, type SpaceKind } from "../support/spaces/range";
import { benefitOf, symbols, type Benefit } from "./benefits";
import { branchText, firmHref, ownOf, stepOf, type FirmRow } from "./firm-rows";
import type { Face } from "./Shelf";

/** 공고문에서 온 긴 설명은 첫 토막만 카드에 둔다 */
export const gist = (text: string) => text.replace(/^[\s\-·○❍□■▪•*]+/, "").split(/\s*[□■❍▪]\s*/)[0].replace(/[‧･ㆍ]/g, "·").replace(/\s+(?:\/\s*)?-\s+/g, " · ").replace(/(?:[\s,]*·\s+)+/g, " · ").trim();

/** 투자 분야의 그림과 카드 색. 색은 지원사업 카드의 것을 나눠 쓴다 */
const looks: Record<string, [mark: string, type: Benefit]> = {
  "AI·소프트웨어": ["M7 7h10v10H7zM10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4", "tech"],
  "바이오·헬스": ["M12 20Q4 15 4 9a4 4 0 0 1 8-1.500A4 4 0 0 1 20 9q0 6-8 11zM7 12h3l1.500-3 2 5 1-2h2.500", "grant"],
  "제조·소재·부품": [symbols.tech, "biz"],
  "에너지·환경": ["M12 21v-9M12 12q0-7-8-7q0 7 8 7M12 15q0-6 8-6q0 6-8 6M7 21h10", "people"],
  "콘텐츠·문화": ["M3 5h18v14H3zM10 9l5 3-5 3z", "event"],
  "모빌리티·우주": [symbols.biz, "global"],
  "농식품·해양": ["M12 21V9M12 20q-6 0-7-6 6 0 7 6M12 20q6 0 7-6-6 0-7 6M12 12q-4-4 0-9 4 5 0 9", "loan"],
  "소비재·커머스": ["M5 8h14l-1 13H6zM9 8a3 3 0 0 1 6 0", "market"],
  "소셜임팩트": [symbols.people, "training"],
  "전 분야": [symbols.investment, "investment"],
};
const known = (r: FirmRow) => r.sectors.filter(v => fields.includes(v)), every = (r: FirmRow) => r.sectors.some(v => /^(전|모든)\s*(산업|사업)?\s*분야$/.test(v));

/** 투자사 카드. 분야가 여럿이면 투자사마다 다른 것을 앞세우고 나머지는 아래에 적는다. 고른 분야가 있으면 그 분야를 앞세운다 */
export function firmFace(r: FirmRow, field = "all"): Face {
  const { f } = r, step = stepOf(r), mine = known(r), main = field !== "all" ? field : mine.length ? mine[f.id % mine.length] : every(r) ? "전 분야" : r.sectors.length ? "그 외 분야" : "분야 미확인";
  const rest = mine.length ? mine.filter(v => v !== main) : main === "그 외 분야" ? r.sectors : [], [mark, type] = looks[main] ?? [symbols.investment, "other"];
  const get = ownOf(r) || rest.slice(0, 3).join(" · ") || (f.vc?.live ? `운용 펀드 ${f.vc.live}개 · ${money(f.vc.liveSize)}` : "");
  return { href: firmHref(f), title: f.name, type, mark, kind: main, badge: step === "단계 미확인" ? undefined : step, get, place: f.region || "지역 확인 전", who: branchText(f), short: true };
}
/** 투자사가 여는 프로그램이나 서비스의 카드. 여는 곳을 앞세우고, 그림과 색은 그 투자사의 카드와 같다 */
export function offerFace(x: Offer, row?: FirmRow, field?: string): Face {
  const { mark, type } = row ? firmFace(row, field) : { mark: symbols.global, type: "global" as const }, does = benefitOf({ name: x.title, form: "", benefit: x.text });
  return { href: x.url, title: x.title, type, mark, kind: x.by, badge: x.badge || undefined, tone: x.badge === "접수 중" ? "live" : undefined, get: gist(x.text), place: placeText(x.firm), who: does.type === "other" ? "" : does.label };
}

const tones: Record<SpaceKind, Benefit> = { 창업보육센터: "space", "1인창조기업지원센터": "investment", 창조경제혁신센터: "training", 중장년기술창업센터: "loan", 여성기업종합지원센터: "market", 기타: "other" };
const factsOf = (b: Space) => [b.count ? `${b.seats ? "좌석" : "공간"} ${b.count}개` : "", b.size ? sizeText(b.size) : "", b.rent ? wonText(b.rent).replaceAll(" ", "\u00a0") + "부터" : "", b.free ?? ""].filter(Boolean).join(" · ");
export const spacePlace = (b: Space) => [b.region, b.district].filter(Boolean).join(" ");
/** 창업 공간 카드. 위치가 고르는 까닭이라 지역을 앞세우고, 아래에는 나머지 주소를 적는다 */
export const spaceFace = (b: Space): Face => ({
  href: "/?tab=support&group=spaces&region=" + encodeURIComponent(b.region), title: spaceName(b), type: tones[kindOf(b.category)], mark: "M12 21q-7-7-7-11a7 7 0 0 1 14 0q0 4-7 11zM14.500 10a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0",
  kind: spacePlace(b) || "지역 확인 전", badge: b.open ? `예약 가능 ${b.open}` : undefined, tone: "live", get: factsOf(b), place: "", who: b.address, short: true,
});
