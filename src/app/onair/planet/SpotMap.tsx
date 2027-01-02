import { useEffect, useMemo, useRef } from "react";
import { areaAt, districtBounds, heartOf, regionAt, regionBounds, regionNames, ringsIn, ringsOf } from "../../support/korea";
import { MapGuard } from "../../support/MapGuard";
import type { NaverMapObject, NaverMaps } from "../../support/naver";
import { optionsOf, useNaver, zoomOf } from "../../support/naverView";
import { lngLat, type Place } from "../../support/near";
import s from "./planet.module.css";

const blue = "#1f6dc2";
const ringsAt = (p: Place) => { const own = p.district ? ringsOf(p.region, p.district) : []; return own.length ? own : ringsIn(p.region); };
const boundsAt = (p: Place) => p.district && districtBounds(p.region, p.district) || regionBounds(p.region);
/** 이름표가 서는 곳: 그 시·군·구나 시·도의 땅 안쪽 */
const heart = (p: Place) => {
  const own = p.district && heartOf(p.region, p.district), at = regionAt(p.region), b = regionBounds(p.region);
  return own || (at && areaAt(at.x, at.y)?.region === p.region ? at : { x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2 });
};
const frameOf = (spots: Place[]) => { const all = spots.map(boundsAt); return { left: Math.min(...all.map(b => b.left)), right: Math.max(...all.map(b => b.right)), top: Math.min(...all.map(b => b.top)), bottom: Math.max(...all.map(b => b.bottom)) }; };

/** 상세 내용 안의 작은 지도: 어느 지역인지 그 땅을 칠해 보인다 */
export default function SpotMap({ spots, name }: { spots: Place[]; name: string }) {
  const { maps, failed } = useNaver(), plain = <Plain spots={spots}/>;
  return <MapGuard instead={plain}>{failed ? plain : maps ? <Paper maps={maps} spots={spots} name={name}/> : null}</MapGuard>;
}

function Paper({ maps, spots, name }: { maps: NaverMaps; spots: Place[]; name: string }) {
  const box = useRef<HTMLDivElement>(null), key = JSON.stringify(spots);
  useEffect(() => {
    const el = box.current!.parentElement!, list: Place[] = JSON.parse(key), b = frameOf(list), one = list.length === 1 ? list[0] : undefined;
    const pin = one && lngLat(heart(one)), mid = lngLat(one?.district ? heart(one) : { x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2 }), centre = new maps.LatLng(mid.lat, mid.lng);
    const near = () => Math.max(6, Math.min(11, Math.floor(zoomOf(Math.min((el.clientWidth - 40) / (b.right - b.left), (el.clientHeight - 40) / (b.bottom - b.top)), mid.lat) + .2)));
    // 손가락으로는 창을 넘기는 것이 먼저라 지도를 끌지 않는다
    const map: NaverMapObject = new maps.Map(box.current!, { ...optionsOf(maps, true), center: centre, zoom: near(), size: new maps.Size(el.clientWidth, el.clientHeight), draggable: matchMedia("(pointer:fine)").matches });
    for (const p of list) new maps.Polygon({ map, clickable: false, paths: ringsAt(p).map(r => r.map(([x, y]) => { const q = lngLat({ x, y }); return new maps.LatLng(q.lat, q.lng); })),
      fillColor: blue, fillOpacity: .16, strokeColor: blue, strokeOpacity: p.district ? .9 : .45, strokeWeight: p.district ? 2 : 1 });
    if (pin) {
      const tag = document.createElement("span");
      tag.className = s.flag; tag.textContent = name;
      new maps.Marker({ map, position: new maps.LatLng(pin.lat, pin.lng), icon: { content: tag, anchor: new maps.Point(0, 0) }, clickable: false });
    }
    let w = el.clientWidth, h = el.clientHeight;
    const watch = new ResizeObserver(() => { if (!el.clientWidth || el.clientWidth === w && el.clientHeight === h) return; w = el.clientWidth; h = el.clientHeight; map.setSize(new maps.Size(w, h)); map.setZoom(near(), false); map.setCenter(centre); });
    watch.observe(el);
    return () => { watch.disconnect(); map.destroy(); };
  }, [maps, key, name]);
  return <div ref={box}/>;
}

const draw = (rings: number[][][]) => rings.map(r => "M" + r.map(([x, y]) => `${(x * 1000).toFixed(1)} ${(y * 1000).toFixed(1)}`).join("L") + "Z").join("");
/** 네이버 지도를 받지 못했을 때의 우리 지도 */
function Plain({ spots }: { spots: Place[] }) {
  const { view, land, own } = useMemo(() => {
    const b = frameOf(spots), x = (b.left + b.right) * 500, y = (b.top + b.bottom) * 500, r = Math.max((b.right - b.left) / 2, b.bottom - b.top) * 800;
    return { view: `${x - r * 2} ${y - r} ${r * 4} ${r * 2}`, land: draw(regionNames.flatMap(ringsIn)), own: draw(spots.flatMap(ringsAt)) };
  }, [spots]);
  return <svg className={s.plain} viewBox={view} preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path d={land}/><path d={own} data-own=""/></svg>;
}
