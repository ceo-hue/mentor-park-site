import { instKey, type Institution } from "../institutions/institutions";
import { placeOf } from "../institutions/seek";

/** 투자사 이름 → 시·군·구 */
export type Seats = Record<string, string>;

/** 기관 자료에 같은 이름과 같은 시·도로 있는 투자사만 자리를 잇는다. 나머지는 시·도까지만 안다 */
export function seatsOf(firms: { name: string; region?: string }[], institutions: Institution[]): Seats {
  const known = new Map<string, Institution>();
  for (const i of institutions) if (placeOf(i) && !known.has(instKey(i.name))) known.set(instKey(i.name), i);
  return Object.fromEntries(firms.flatMap(f => {
    const same = known.get(instKey(f.name)), place = same && placeOf(same);
    return place?.district && place.region === f.region ? [[f.name, place.district]] : [];
  }));
}
