import { districtAt, districtsIn, nowName, regionNames } from "../korea";
import { distance, spotOf, type Place } from "../near";
import type { Institution } from "./institutions";

export { distance };
export type Spot = Place & { label: string };

const flat = (s: string) => s.normalize("NFKC").toLowerCase().replace(/[\s·ㆍ‧.,\-_()]/g, "");
/** 이름 뒤의 약칭을 뗀다: "강원정보문화산업진흥원(GICA)" */
export const plainName = (i: Institution) => i.name.replace(/\s*\([^()]*\)\s*$/, "") || i.name;

const long: Record<string, string> = { 충청북도: "충북", 충청남도: "충남", 전라북도: "전북", 전라남도: "전남", 경상북도: "경북", 경상남도: "경남" };
const regionIn = (addr: string) => { const head = addr.trim().split(/\s+/)[0] ?? ""; return long[head] ?? regionNames.find(r => head.startsWith(r)) ?? ""; };

const places = new WeakMap<Institution, Place | null>();
/** 기관의 시·군·구. 칸이 비었으면 주소에서 읽는다. 알 수 없으면 없다 */
export function placeOf(i: Institution): Place | undefined {
  const kept = places.get(i);
  if (kept !== undefined) return kept ?? undefined;
  const region = i.region && i.region !== "전국" ? i.region : regionIn(i.addr ?? "");
  const words = [i.district ?? "", ...(i.district ?? "").split(/\s+/), ...(i.addr ?? "").split(/\s+/).slice(0, 4)];
  const district = region === "세종" ? "" : words.map(w => region && w && districtAt(region, w) ? nowName(region, w) || w : "").find(Boolean) ?? "";
  const place = region && (district || region === "세종") && spotOf({ region, district }) ? { region, district } : null;
  places.set(i, place);
  return place ?? undefined;
}

const spots: (Spot & { keys: string[] })[] = regionNames.flatMap(region => [
  { region, district: "", label: region, keys: [flat(region)] },
  ...districtsIn(region).map(d => nowName(region, d) || d).map(district => ({ region, district, label: region + " " + district, keys: [flat(district), flat(region + district)] })),
]);
/** 이름이 딱 맞는 것, 앞이 맞는 것 차례로 */
function rank(keys: string[], q: string) { return keys.includes(q) ? 0 : keys.some(k => k.length - q.length === 1 && k.startsWith(q)) ? 1 : keys.some(k => k.startsWith(q)) ? 2 : 3; }
export function seekSpots(query: string, limit = 6): Spot[] {
  const q = flat(query);
  if (!q) return [];
  return spots.map(s => ({ s, at: rank(s.keys, q) })).filter(x => x.at < 3).sort((a, b) => a.at - b.at || Number(!!a.s.district) - Number(!!b.s.district)).slice(0, limit)
    .map(({ s: { region, district, label } }) => ({ region, district, label }));
}

/** 이름, 거점, 종류로 찾은 기관. 지도에 놓을 수 있는 곳이 먼저다 */
export function seekOrgs(list: Institution[], query: string): Institution[] {
  const q = flat(query);
  if (q.length < 2) return [];
  return list.map(i => {
    const name = flat(i.name);
    return { i, at: name.startsWith(q) ? 0 : name.includes(q) ? 1 : flat((i.place ?? "") + "|" + (i.cat ?? "")).includes(q) ? 2 : 9 };
  }).filter(x => x.at < 9).sort((a, b) => a.at - b.at || Number(!!placeOf(b.i)) - Number(!!placeOf(a.i)) || (b.i.programs ?? 0) - (a.i.programs ?? 0) || a.i.name.localeCompare(b.i.name, "ko")).map(x => x.i);
}

/** 그 시·군·구에 있는 기관 */
export const orgsIn = (list: Institution[], { region, district }: Place) => list.filter(i => { const p = placeOf(i); return p?.region === region && p.district === district; })
  .sort((a, b) => (b.programs ?? 0) - (a.programs ?? 0) || a.name.localeCompare(b.name, "ko"));
