import { useEffect, useState, type RefObject } from "react";
import { loadNaver, onRefused, type NaverMapObject, type NaverMaps } from "./naver";
import { KM } from "./near";

/** 네이버 지도의 확대 단계와 1km 의 px */
const meters = (lat: number) => 156543.034 * Math.cos(lat * Math.PI / 180);
export const zoomOf = (s: number, lat: number) => Math.log2(meters(lat) * (s / KM) / 1000);
export const pxOf = (zoom: number, lat: number) => 1000 * 2 ** zoom / meters(lat);
export const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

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

/** 지도 칸의 크기. 칸이 사라지면 지도도 치운다 */
export function useMapSize(maps: NaverMaps, box: RefObject<HTMLDivElement | null>, map: RefObject<NaverMapObject | undefined>, desk?: boolean) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    // 네이버 지도는 자기 칸의 크기를 고정하므로 바깥 칸에서 잰다. 휴대폰의 아래 22px 은 둥근 판에 가리는 자리
    const el = box.current!.parentElement!;
    const under = desk ? 0 : 22;
    let timer = 0;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight - under });
    // 목록이 움직이는 동안 크기는 바로 따라가고, 자리는 멈춘 뒤 한 번만 맞춘다
    const watch = new ResizeObserver(() => {
      map.current?.setSize(new maps.Size(el.clientWidth, el.clientHeight - under));
      clearTimeout(timer);
      timer = window.setTimeout(measure, 120);
    });
    watch.observe(el); measure();
    return () => { watch.disconnect(); clearTimeout(timer); map.current?.destroy(); map.current = undefined; };
  }, [maps, box, map, desk]);
  return size;
}

/** 지도를 만들 때의 공통 설정. PC 에서는 휠로 목록을 넘길 수 있게 확대를 단추로 한다 */
export const optionsOf = (maps: NaverMaps, desk?: boolean) => ({ minZoom: 6, maxZoom: 15, scaleControl: false, mapDataControl: true, scrollWheel: !desk,
  logoControl: true, logoControlOptions: { position: maps.Position.BOTTOM_LEFT }, mapDataControlOptions: { position: maps.Position.BOTTOM_LEFT } });
