import { useEffect, useRef, useState } from "react";
import { ringsOf } from "./korea";
import { loadNaver, onRefused, type NaverMapObject, type NaverMaps } from "./naver";
import { arrange, fit, KM, lngLat, spotAt, spotOf, type Place } from "./near";
import NearMap, { type NearProps } from "./NearMap";
import n from "./nearMap.module.css";

/** 네이버 지도의 확대 단계와 1km 의 px */
const meters = (lat: number) => 156543.034 * Math.cos(lat * Math.PI / 180);
const zoomOf = (s: number, lat: number) => Math.log2(meters(lat) * (s / KM) / 1000);
const pxOf = (zoom: number, lat: number) => 1000 * 2 ** zoom / meters(lat);
const same = (a: Place | undefined, b: Place) => a?.region === b.region && a.district === b.district;
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** 네이버 지도 위의 내 주변. 지도를 받지 못하면 우리 지도로 보인다 */
export default function NaverMap(props: NearProps) {
  const [maps, setMaps] = useState<NaverMaps>(), [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    loadNaver().then(m => { if (live) setMaps(() => m); }, () => { if (live) setFailed(true); });
    const off = onRefused(() => setFailed(true));
    return () => { live = false; off(); };
  }, []);
  if (failed) return <div className={n.night}><NearMap {...props}/></div>;
  return maps ? <Around {...props} maps={maps}/> : <div className={n.paper} role="status" aria-label="지도 불러오는 중"/>;
}

function Around({ maps, me, spots, at, pick, covered, home, desk, lit }: NearProps & { maps: NaverMaps }) {
  const box = useRef<HTMLDivElement>(null), map = useRef<NaverMapObject>(undefined);
  const [size, setSize] = useState({ w: 0, h: 0 }), [view, setView] = useState<{ zoom: number; x: number; y: number }>();
  const choose = useRef(pick), sized = useRef(size);
  useEffect(() => { choose.current = pick; });
  const from = spotOf(me)!, to = at && !same(at, me) ? spotOf(at) : undefined;
  const { x: fx, y: fy } = from, tx = to?.x, ty = to?.y;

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
  }, [maps, desk]);

  // 내 위치를 검색창 아래의 가운데에 두고, 고른 곳이 멀면 함께 보이게 물러난다
  useEffect(() => {
    if (!size.w || !size.h) return;
    const next = fit({ x: fx, y: fy }, tx === undefined || ty === undefined ? undefined : { x: tx, y: ty }, size.w, size.h - covered);
    const { lat, lng } = lngLat(next);
    const level = Math.max(6, Math.min(14, Math.floor(zoomOf(next.s, lat) + (next.far ? 0 : .35))));
    const centre = new maps.LatLng(lat + covered / 2 / pxOf(level, lat) / 111.2, lng);
    if (!map.current) {
      sized.current = size;
      const m = map.current = new maps.Map(box.current!, { center: centre, zoom: level, minZoom: 6, maxZoom: 15, scaleControl: false, mapDataControl: true,
        // PC 에서는 휠로 목록을 넘길 수 있게 확대를 단추로 한다
        scrollWheel: !desk,
        logoControl: true, logoControlOptions: { position: maps.Position.BOTTOM_LEFT }, mapDataControlOptions: { position: maps.Position.BOTTOM_LEFT } });
      // 멈춘 자리에서 보이는 범위에 맞춰 이름표를 놓는다
      const look = () => { const c = m.getCenter(); setView({ zoom: m.getZoom(), ...spotAt(c.lng(), c.lat()) }); };
      maps.Event.addListener(m, "idle", look);
      const frame = requestAnimationFrame(look);
      return () => cancelAnimationFrame(frame);
    }
    const resized = sized.current !== size;
    sized.current = size;
    if (resized || still()) { map.current.setZoom(level, false); map.current.setCenter(centre); }
    else map.current.morph(centre, level, { duration: 420, easing: "easeOutCubic" });
  }, [maps, fx, fy, tx, ty, size, covered, home, desk]);

  // 내 지역과 고른 지역
  const ready = !!view;
  const { region, district } = me, atRegion = to && at?.region, atDistrict = to && at?.district;
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    const point = (x: number, y: number) => { const p = lngLat({ x, y }); return new maps.LatLng(p.lat, p.lng); };
    const area = (r: string, d: string, on: boolean) => new maps.Polygon({ map: m, clickable: false, paths: ringsOf(r, d).map(ring => ring.map(([x, y]) => point(x, y))),
      fillColor: on ? "#225fca" : "#ffb23f", fillOpacity: on ? .16 : .2, strokeColor: on ? "#225fca" : "#e78500", strokeOpacity: .9, strokeWeight: 2 });
    const drawn = [area(region, district, false)];
    if (atRegion && atDistrict !== undefined) drawn.push(area(atRegion, atDistrict, true));
    if (tx !== undefined && ty !== undefined) drawn.push(new maps.Polyline({ map: m, clickable: false, path: [point(fx, fy), point(tx, ty)], strokeColor: "#225fca", strokeOpacity: .85, strokeWeight: 2.5, strokeStyle: "shortdash", strokeLineCap: "round" }));
    return () => drawn.forEach(d => d.setMap(null));
  }, [maps, ready, region, district, atRegion, atDistrict, fx, fy, tx, ty]);

  // 이름표와 거리 원은 확대할 때마다 겹치지 않게 다시 놓는다
  const label = JSON.stringify(spots);
  useEffect(() => {
    const m = map.current;
    if (!m || !view) return;
    const { zoom } = view;
    const point = (p: { x: number; y: number }) => { const q = lngLat(p); return new maps.LatLng(q.lat, q.lng); };
    const all = JSON.parse(label) as NearProps["spots"];
    const km = pxOf(zoom, lngLat({ x: fx, y: fy }).lat), k = km * KM;
    const put = (p: { x: number; y: number }, el: HTMLElement, zIndex: number) => new maps.Marker({ map: m, position: point(p), icon: { content: el, anchor: new maps.Point(0, 0) }, clickable: false, zIndex });
    const button = (cls: string, place: Place, count: number, name: string) => {
      const el = document.createElement("button"), b = document.createElement("b");
      el.type = "button"; el.className = cls; b.textContent = String(count);
      el.append(...name ? [name + " "] : [], b);
      el.addEventListener("click", () => choose.current(place));
      return el;
    };
    const rings = [5, 10, 20, 50, 100, 200].filter(r => r * km > 44 && r * km < Math.max(size.w, size.h) * .56).slice(0, 2);
    const marks = rings.map(r => ({ r, x: fx + r / KM * .34, y: fy + r / KM * .94 }));
    const taken = [[-46, -17, 46, 17], ...marks.map(p => [(p.x - fx) * k - 22, (p.y - fy) * k - 10, (p.x - fx) * k + 22, (p.y - fy) * k + 10])];
    // 화면에서의 자리: 검색창 아래부터 네이버 표시 위까지, 단추 자리는 비운다
    const sx = size.w / 2 + (fx - view.x) * k, sy = size.h / 2 + (fy - view.y) * k;
    if (covered) taken.push([size.w - 118 - sx, size.h - 82 - sy, size.w - sx, size.h - sy]);
    if (desk) taken.push([-sx, -sy, 150 - sx, 64 - sy], [size.w - 196 - sx, -sy, size.w - sx, 64 - sy], [size.w - 66 - sx, size.h - 110 - sy, size.w - sx, size.h - sy]);
    const pins = arrange(all.flatMap(s => { const p = spotOf(s.place); return p && !same(me, s.place) ? [{ ...s, spot: p, x: (p.x - fx) * k, y: (p.y - fy) * k, name: s.place.district || s.place.region, on: s.place.region === atRegion && s.place.district === atDistrict }] : []; })
      .filter(p => p.on || p.x + sx > 12 && p.x + sx < size.w - 12 && p.y + sy > covered + 14 && p.y + sy < size.h - 52)
      .sort((a, b) => Number(b.on) - Number(a.on) || Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y)), taken, [-sx, size.w - sx]);
    const drawn = [
      ...rings.map(r => new maps.Circle({ map: m, clickable: false, center: point({ x: fx, y: fy }), radius: r * 1000, fillColor: "#225fca", fillOpacity: .025, strokeColor: "#225fca", strokeOpacity: .5, strokeWeight: 1.5, strokeStyle: "shortdash" })),
      ...marks.map(p => { const el = document.createElement("span"); el.className = n.km; el.textContent = p.r + "km"; return put(p, el, 1); }),
      ...pins.map(p => {
        const el = button(n.pin, p.place, p.count, p.named ? p.name : "");
        if (!p.named) el.dataset.dot = "";
        el.dataset.at = p.place.region + "|" + p.place.district;
        el.setAttribute("aria-pressed", String(p.on));
        el.setAttribute("aria-label", `${p.place.region} ${p.place.district} ${p.count}건`);
        return put(p.spot, el, p.on ? 4 : 2);
      }),
    ];
    const count = all.find(s => same(me, s.place))?.count ?? 0, mine = button(n.me, { region, district }, count, district || region);
    mine.prepend(document.createElement("i"));
    mine.setAttribute("aria-label", `내 위치 ${district || region} ${count}건`);
    drawn.push(put({ x: fx, y: fy }, mine, 3));
    return () => drawn.forEach(d => d.setMap(null));
  }, [maps, view, label, region, district, atRegion, atDistrict, fx, fy, size.w, size.h, covered, desk]); // eslint-disable-line react-hooks/exhaustive-deps

  // 목록에서 가리킨 공고의 이름표만 밝힌다. 지도는 움직이지 않는다
  const key = lit && lit.region + "|" + lit.district;
  useEffect(() => { box.current?.querySelectorAll<HTMLElement>("button[data-at]").forEach(el => el.toggleAttribute("data-lit", el.dataset.at === key)); }, [key, view, label]);

  return <div className={n.paper} data-desk={desk || undefined}><div ref={box} className={n.naver}/>
    {desk && <div className={n.zoom}>
      <button type="button" aria-label="지도 확대" title="확대" onClick={() => map.current?.zoomBy(1, undefined, true)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>
      <button type="button" aria-label="지도 축소" title="축소" onClick={() => map.current?.zoomBy(-1, undefined, true)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg></button>
    </div>}
  </div>;
}
