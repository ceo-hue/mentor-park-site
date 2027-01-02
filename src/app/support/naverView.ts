import { useEffect, useState } from "react";
import { loadNaver, onRefused, type NaverMaps } from "./naver";
import { KM } from "./near";

/** 네이버 지도의 확대 단계와 1km 의 px */
const meters = (lat: number) => 156543.034 * Math.cos(lat * Math.PI / 180);
export const zoomOf = (s: number, lat: number) => Math.log2(meters(lat) * (s / KM) / 1000);

/** 네이버 지도를 받는다. 받지 못하거나 거절되면 failed */
export function useNaver() {
  const [maps, setMaps] = useState<NaverMaps>(), [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    loadNaver().then(m => { if (live) setMaps(() => m); }, () => { if (live) setFailed(true); });
    const off = onRefused(() => setFailed(true));
    return () => { live = false; off(); };
  }, []);
  return { maps, failed };
}

/** 지도를 만들 때의 공통 설정. PC 에서는 휠로 목록을 넘길 수 있게 확대를 단추로 한다 */
export const optionsOf = (maps: NaverMaps, desk?: boolean) => ({ minZoom: 6, maxZoom: 15, scaleControl: false, mapDataControl: true, scrollWheel: !desk,
  logoControl: true, logoControlOptions: { position: maps.Position.BOTTOM_LEFT }, mapDataControlOptions: { position: maps.Position.BOTTOM_LEFT } });
