import { useEffect, useState, useSyncExternalStore } from "react";
import type { Place } from "../support/near";
import type { Item } from "./directory";

/** 고른 내 위치. 이 기기에만 두고 서버로 보내지 않는다 */
const KEY = "onair-place";
const listeners = new Set<() => void>();
let raw: string | null | undefined, value: Place | undefined;

function read() {
  let next: string | null;
  try { next = localStorage.getItem(KEY); } catch { next = raw ?? null; }
  if (next === raw) return value;
  raw = next;
  try {
    const p = JSON.parse(next ?? "null");
    value = p && typeof p.region === "string" && typeof p.district === "string" ? { region: p.region, district: p.district } : undefined;
  } catch { value = undefined; }
  return value;
}
export function setPlace(next?: Place) {
  const text = next ? JSON.stringify(next) : null;
  try { if (text) localStorage.setItem(KEY, text); else localStorage.removeItem(KEY); } catch { raw = text; value = next; }
  listeners.forEach(tell => tell());
}
const listen = (tell: () => void) => {
  listeners.add(tell); window.addEventListener("storage", tell);
  return () => { listeners.delete(tell); window.removeEventListener("storage", tell); };
};
export const usePlace = () => useSyncExternalStore<Place | undefined>(listen, read, () => undefined);
export const placeName = (p: Place) => p.district || p.region;

type Row = { item: Item; areas: string[] };
/** 공고가 한 시·군·구의 것일 때 그 자리 */
export const exact = (row: Row): Place | undefined => row.areas.length === 1 && (row.item.notice!.district || row.areas[0] === "세종") ? { region: row.areas[0], district: row.item.notice!.district } : undefined;
export const samePlace = (a?: Place, b?: Place) => !!a && a.region === b?.region && a.district === b.district;
/** 시·군·구마다의 건수 */
export function spotsOf(rows: Row[]) {
  const tally = new Map<string, { place: Place; count: number }>();
  for (const row of rows) {
    const at = exact(row);
    if (!at) continue;
    const k = at.region + "|" + at.district, had = tally.get(k);
    if (had) had.count++; else tally.set(k, { place: at, count: 1 });
  }
  return [...tally.values()];
}
export const kmText = (km?: number) => km === undefined ? "" : Math.max(1, Math.round(km)) + "km";

export type Near = typeof import("../support/near");
/** 경계 자료는 무거워 위치를 쓸 때만 받는다 */
export function useNear(on: boolean) {
  const [near, setNear] = useState<Near>();
  useEffect(() => {
    if (!on || near) return;
    let live = true;
    import("../support/near").then(m => { if (live) setNear(m); }).catch(() => {});
    return () => { live = false; };
  }, [on, near]);
  return near;
}
