import { districtAt, districtsIn, outlines, regionAt, regionNames } from "./korea";

/** 내 위치: 시·군·구까지만 받는다. 세종은 시·군·구가 없다 */
export type Place = { region: string; district: string };
type Point = { x: number; y: number };

export { outlines };
export const regions = regionNames;
export const districtsOf = (region: string) => districtsIn(region).sort((a, b) => a.localeCompare(b, "ko"));

/** 지도의 1 은 위도 2.75도 */
export const KM = 2.75 * 111.2;
export const NEAR = 20;

export const keyOf = (p: Place) => p.region + "|" + p.district;
/** 시·군·구의 가운데. 시·도만 아는 곳은 없다 */
export const spotOf = (p: Place): Point | undefined => districtAt(p.region, p.district);
export const known = (p: Place) => !!spotOf(p);

/** 시·군·구 가운데끼리의 직선 거리 */
export function distance(a: Place, b: Place) {
  const from = spotOf(a), to = spotOf(b);
  return from && to ? Math.hypot(from.x - to.x, from.y - to.y) * KM : undefined;
}

export type Reach = "내 지역" | "20km 안" | "전국" | "더 먼 곳";
export const reaches: Reach[] = ["내 지역", "20km 안", "전국", "더 먼 곳"];

/** 내 위치에서 가까운 순. 내 지역과 전국은 받은 차례(마감 순)를 지킨다 */
export function byDistance<T extends { areas: string[]; district: string }>(rows: T[], me: Place) {
  const far = (r: T) => {
    const from = spotOf(me), to = regionAt(r.areas[0]);
    return from && to ? Math.hypot(from.x - to.x, from.y - to.y) * KM : 9999;
  };
  return rows.map((row, i) => {
    const km = row.areas.length === 1 ? distance(me, { region: row.areas[0], district: row.district }) : undefined;
    const here = row.areas.includes(me.region) && (!row.district || row.district === me.district);
    const reach: Reach = here ? "내 지역" : row.areas.includes("전국") ? "전국" : km !== undefined && km <= NEAR ? "20km 안" : "더 먼 곳";
    return { ...row, reach, km: here ? undefined : km, at: reach === "내 지역" || reach === "전국" ? 0 : km ?? far(row), i };
  }).sort((a, b) => reaches.indexOf(a.reach) - reaches.indexOf(b.reach) || a.at - b.at || a.i - b.i);
}
