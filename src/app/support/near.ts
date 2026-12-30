import { districtAt, districtsIn, regionAt, regionNames } from "./korea";

/** 내 위치: 시·군·구까지만 받는다. 세종은 시·군·구가 없다 */
export type Place = { region: string; district: string };
type Point = { x: number; y: number };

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

/** 지도의 자리를 경도와 위도로 */
export const lngLat = (p: Point) => ({ lng: p.x * 2.75 / .81 + 127.8, lat: 35.86 - p.y * 2.75 });

export const spotAt = (lng: number, lat: number): Point => ({ x: (lng - 127.8) * .81 / 2.75, y: (35.86 - lat) / 2.75 });

/** 내 위치를 가운데에, 고른 곳이 멀면 둘이 함께 보이게. s 는 지도의 1 에 해당하는 px */
export function fit(from: Point, to: Point | undefined, w: number, height: number) {
  // 목록이 막 접히는 순간에는 남는 높이가 거의 없다
  const h = Math.max(90, height);
  // 낮은 지도에서는 20km 원이 위아래로 조금 넘쳐도 가까운 이름이 보이게 한다
  const wide = w / 2 - 30, tall = h / 2 - 16, reach = NEAR / KM, low = h < 280;
  const dx = to ? to.x - from.x : 0, dy = to ? to.y - from.y : 0;
  const base = low ? tall / (reach * .6) : Math.min(wide, tall) / reach;
  const far = Math.hypot(dx, dy) > reach || low && (Math.abs(dy) * base > tall * .7 || Math.abs(dx) * base > wide * .8);
  return far ? { x: from.x + dx / 2, y: from.y + dy / 2, s: Math.min(base, wide * .82 / Math.max(.001, Math.abs(dx) / 2), tall * .76 / Math.max(.001, Math.abs(dy) / 2)), far }
    : { x: from.x, y: from.y, s: base, far };
}

/** 이름이 겹치면 건수만, 그래도 겹치면 숨긴다. 앞에 있는 것이 먼저다 */
export function arrange<T extends { x: number; y: number; name: string; count: number; on: boolean }>(pins: T[], taken: number[][], [left, right] = [-Infinity, Infinity]) {
  const free = (b: number[]) => taken.every(t => b[2] < t[0] - 2 || b[0] > t[2] + 2 || b[3] < t[1] - 2 || b[1] > t[3] + 2);
  return pins.flatMap(pin => {
    const { x, y } = pin, w = 17 + pin.name.length * 6.6 + String(pin.count).length * 4;
    const full = [x - w, y - 14, x + w, y + 14], dot = [x - 12, y - 12, x + 12, y + 12];
    const named = pin.on || full[0] > left + 2 && full[2] < right - 2 && free(full);
    if (!named && !free(dot)) return [];
    taken.push(named ? full : dot);
    return [{ ...pin, named }];
  });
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
