import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { regionsOf, type Entry } from "./catalog";
import { areaAt, districtAt, districtBounds, districtsIn, heartOf, nationwide, nowName, regionAt, regionBounds, regionNames, ringsIn, ringsOf } from "./korea";
import type { NaverMapObject, NaverMaps } from "./naver";
import { optionsOf, pxOf, still, useMapSize, useNaver, zoomOf } from "./naverView";
import { arrange, KM, lngLat, spotAt, spread, type Place } from "./near";
import { groupOf, pinSvg } from "./institutions/mark";
import { MapGuard } from "./MapGuard";
import { ZoomButtons } from "./NaverMap";
import n from "./nearMap.module.css";

type Props = {
  /** 지역을 빼고 고른 공고: 이름표의 건수 */
  everywhere: Entry[];
  region: string; district: string;
  choose: (region: string, district: string) => void;
  /** 목록에서 가리킨 곳. 지도는 움직이지 않고 그 자리만 밝힌다 */
  lit?: Place;
  /** 위에 덮인 검색창의 높이 */
  covered: number;
  /** PC 의 오른쪽 칸 */
  desk?: boolean;
  /** 고른 기관: 이름표 대신 그 시·군·구에 핀 하나를 세운다 */
  org?: { name: string; cat?: string };
  /** 시·도까지만 세는 자료: 시·도를 골라도 시·군·구로 나누지 않는다 */
  coarse?: boolean;
  /** 투자사: 보라색 표시, "전국 사업" 없음 */
  firms?: boolean;
  /** 전국을 대상으로 하는 것이 없는 자료: "전국 사업" 없음 */
  bare?: boolean;
  unit?: string;
  /** 경계의 색. 새 디자인만 정하고, 그때는 좁은 칸에서도 단추가 이름표를 가리지 않게 비킨다 */
  tone?: string;
  /** 왼쪽 위 단추 옆 */
  beside?: ReactNode;
};
type View = { zoom: number; x: number; y: number };
/** 백령도와 울릉도를 뺀 전국 */
const nw = spotAt(125.9, 38.65), se = spotAt(129.8, 33.05);
const land = { left: nw.x, top: nw.y, right: se.x, bottom: se.y };
/** 낮은 휴대폰: 제주를 뺀 땅. 제주의 이름은 아래 끝에 둔다 */
const mainland = { ...land, top: spotAt(0, 37.95).y, bottom: spotAt(0, 34.6).y };

/** 기관의 핀이 서는 곳: 그 시·군·구의 땅 안쪽 */
function pinAt(region: string, district: string) {
  const b = regionBounds(region);
  return heartOf(region, district) || { x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2 };
}

/** 네이버 지도로 보는 전국. 시·도를 누르면 그 안의 시·군·구로 다가간다. 지도를 받지 못하면 children 의 우리 지도 */
export default function NaverNation({ children, ...props }: Props & { children: ReactNode }) {
  const { maps, failed } = useNaver();
  return <MapGuard instead={children}>{failed ? children : maps ? <Nation {...props} maps={maps}/> : <div className={n.paper} role="status" aria-label="지도 불러오는 중"/>}</MapGuard>;
}

function Nation({ maps, everywhere, region, district, choose, lit, covered, desk, org, coarse: whole, firms, bare = firms, unit = "건", beside, tone }: Props & { maps: NaverMaps }) {
  const box = useRef<HTMLDivElement>(null), map = useRef<NaverMapObject>(undefined);
  const size = useMapSize(maps, box, map, desk), sized = useRef(size);
  const [view, setView] = useState<View>(), [aim, setAim] = useState<View>(), [again, setAgain] = useState(0);
  const inside = !!region && region !== nationwide;
  // 투자사: 시·군·구를 아는 곳이 없으면 시·도로, 섞여 있으면 아는 곳만 세고 나머지는 따로 알린다. 모르는 것을 0으로 보이지 않는다
  const loose = firms && inside ? everywhere.filter(p => p.region === region && !p.district).length : 0;
  const coarse = whole || !!firms && inside && !everywhere.some(p => p.region === region && p.district);
  // 목록이 올라와 지도가 띠만 남았을 때는 고른 곳의 이름만 둔다
  const tight = desk ? size.h < 260 : !covered;

  const low = !desk && !tight && size.h - covered < 330;

  function pick(nextRegion: string, nextDistrict: string) {
    // 고른 곳을 다시 누르면 한 단계 위로
    if (nextDistrict) choose(nextRegion, nextDistrict === district && nextRegion === region ? "" : nextDistrict);
    else choose(nextRegion === region ? "" : nextRegion, "");
  }
  const press = useRef(pick), touch = useRef<(x: number, y: number) => void>(undefined);
  useEffect(() => {
    press.current = pick;
    touch.current = (x, y) => {
      const at = areaAt(x, y);
      if (at) pick(at.region, inside && !coarse && at.region === region ? at.district : "");
    };
  });

  const tally = useMemo(() => {
    const out = new Map<string, number>();
    for (const p of everywhere) for (const r of regionsOf(p)) {
      if (!inside || coarse) out.set(r, (out.get(r) ?? 0) + 1);
      else if (r === region && p.district) out.set(p.district, (out.get(p.district) ?? 0) + 1);
    }
    return out;
  }, [everywhere, inside, region, coarse]);
  // 0건인 지역도 같은 모습으로 둔다
  const tags = useMemo(() => {
    if (!inside) return regionNames.map(name => ({ region: name, district: "", name, count: tally.get(name) ?? 0, spot: regionAt(name) }));
    const names = coarse ? [] : [...new Set([...districtsIn(region).map(d => nowName(region, d) || d), ...tally.keys()])].filter(name => !loose || tally.get(name));
    const list = names.flatMap(name => { const spot = districtAt(region, name); return spot ? [{ region, district: name, name, count: tally.get(name) ?? 0, spot }] : []; });
    // 세종은 시·군·구가 없어 땅의 한가운데에 이름을 둔다
    const b = regionBounds(region);
    return list.length ? list : [{ region, district: "", name: region, count: everywhere.filter(p => regionsOf(p).includes(region)).length, spot: { x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2 } }];
  }, [everywhere, tally, inside, region, coarse, loose]);

  // 손으로 옮기거나 키웠을 때: 처음 자리로 돌아오는 단추를 보인다
  const away = !!view && !!aim && (view.zoom !== aim.zoom || Math.hypot(view.x - aim.x, view.y - aim.y) * pxOf(view.zoom, 36) * KM > 60);

  // 전국, 또는 고른 시·도가 칸에 가득 차게
  const orgName = org?.name ?? "", orgCat = org?.cat ?? "", pinned = !!orgName;
  const near = inside && (tight || pinned) ? district : "";
  useEffect(() => {
    if (!size.w || !size.h) return;
    const area = (near && districtBounds(region, near)) || (inside ? regionBounds(region) : low ? mainland : land);
    const { x, y } = pinned ? pinAt(region, district) : { x: (area.left + area.right) / 2, y: (area.top + area.bottom) / 2 }, { lat, lng } = lngLat({ x, y });
    // 휴대폰에서 시·도를 고르면 아래의 단추만큼 비우고, 이름이 보이게 위아래로 조금 넘쳐도 다가간다
    const phone = !desk && inside && !tight && !pinned, foot = phone ? 56 : 0;
    const s = Math.min((size.w - 48) / (area.right - area.left), Math.max(70, size.h - covered - foot - 40) * (phone ? low ? 3.2 : 1.9 : 1) / (area.bottom - area.top));
    const zoom = Math.max(6, Math.min(near && !pinned ? 10 : 12, Math.floor(zoomOf(s, lat) + .35)));
    // PC 에서는 왼쪽 위의 기관 카드만큼 핀을 오른쪽에 둔다
    const east = pinned && desk && (firms || !bare) ? lngLat({ x: x - 175 / (pxOf(zoom, lat) * KM), y }).lng : lng;
    const middle = lat + (covered - foot) / 2 / pxOf(zoom, lat) / 111.2, centre = new maps.LatLng(middle, east);
    const frame = requestAnimationFrame(() => setAim({ zoom, ...spotAt(east, middle) }));
    if (!map.current) {
      sized.current = size;
      const m = map.current = new maps.Map(box.current!, { ...optionsOf(maps, desk), center: centre, zoom });
      const look = () => { const c = m.getCenter(); setView({ zoom: m.getZoom(), ...spotAt(c.lng(), c.lat()) }); };
      maps.Event.addListener(m, "idle", look);
      // 이름표가 아닌 땅을 눌러도 그 지역을 고른다
      maps.Event.addListener(m, "click", e => {
        if (!e?.coord || (e.domEvent?.target as Element | null)?.closest?.("button")) return;
        const p = spotAt(e.coord.lng(), e.coord.lat());
        touch.current?.(p.x, p.y);
      });
      const first = requestAnimationFrame(look);
      return () => { cancelAnimationFrame(frame); cancelAnimationFrame(first); };
    }
    const resized = sized.current !== size;
    sized.current = size;
    if (resized || still()) { map.current.setZoom(zoom, false); map.current.setCenter(centre); }
    else map.current.morph(centre, zoom, { duration: 420, easing: "easeOutCubic" });
    return () => cancelAnimationFrame(frame);
  }, [maps, region, inside, near, district, size, covered, desk, low, tight, again, pinned, firms, bare]);

  // 고른 시·도의 경계, 고르거나 가리킨 곳
  const ink = tone ?? (firms ? "#7537b0" : "#225fca");
  const ready = !!view, litRegion = lit?.region ?? "", litDistrict = lit?.district ?? "";
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    const draw = (rings: number[][][], strong: boolean) => new maps.Polygon({ map: m, clickable: false,
      paths: rings.map(ring => ring.map(([x, y]) => { const p = lngLat({ x, y }); return new maps.LatLng(p.lat, p.lng); })),
      fillColor: ink, fillOpacity: strong ? .22 : .06, strokeColor: ink, strokeOpacity: strong ? .95 : .4, strokeWeight: strong ? 2 : 1 });
    const drawn = inside ? [draw(ringsIn(region), false)] : [];
    if (inside && district) drawn.push(draw(ringsOf(region, district), true));
    if (litRegion && litRegion !== nationwide && !(litRegion === region && litDistrict === district)) drawn.push(draw(litDistrict ? ringsOf(litRegion, litDistrict) : ringsIn(litRegion), true));
    return () => drawn.forEach(d => d.setMap(null));
  }, [maps, ready, inside, region, district, litRegion, litDistrict, ink]);

  // 이름표는 멈출 때마다 겹치지 않게 다시 놓는다
  const key = litRegion && litRegion + "|" + (inside ? litDistrict : ""), only = tight || !desk && inside ? key : "";
  useEffect(() => {
    const m = map.current;
    if (!m || !view) return;
    if (orgName) {
      const at = lngLat(pinAt(region, district));
      const el = document.createElement("div"), name = document.createElement("b");
      el.className = n.org; el.innerHTML = pinSvg(groupOf(orgCat)); el.setAttribute("aria-hidden", "true");
      name.textContent = orgName; el.append(name);
      const mark = new maps.Marker({ map: m, position: new maps.LatLng(at.lat, at.lng), icon: { content: el, anchor: new maps.Point(0, 0) }, clickable: false, zIndex: 5 });
      return () => mark.setMap(null);
    }
    const k = pxOf(view.zoom, lngLat(view).lat) * KM;
    const pins = tags.map(t => ({ ...t, id: t.region + "|" + t.district, on: inside && t.district === district, x: size.w / 2 + (t.spot.x - view.x) * k, y: size.h / 2 + (t.spot.y - view.y) * k }))
      .filter(p => !tight || p.on || p.id === only)
      .sort((a, b) => Number(b.on) - Number(a.on) || Number(b.id === only) - Number(a.id === only) || b.count - a.count);
    // 단추 자리는 비운다
    const taken = [[0, covered, beside ? 290 : 200, covered + 64], ...desk ? [[size.w - 136, 0, size.w, 64], [size.w - 66, size.h - 110, size.w, size.h]] : [[size.w - (inside ? 250 : 64), size.h - 82, size.w, size.h]]];
    const placed = inside && !tight
      ? arrange(pins.filter(p => p.on || p.x > 12 && p.x < size.w - 12 && p.y > covered + 14 && p.y < size.h - 34), taken, [0, size.w]).filter(p => p.named || p.count)
      : spread(pins, { small: low, ...away || tight ? { top: -Infinity, bottom: Infinity, blocks: [] }
        : { top: covered + 16, bottom: size.h - (desk ? 38 : 31), blocks: desk ? !tone || size.w > 480 ? [] : [...bare ? [] : [[0, 8, 136, 60]], [size.w - 116, 8, size.w, 60], [size.w - 66, size.h - 110, size.w, size.h]] : [[size.w - 112, covered + 8, size.w, covered + 60], [size.w - 68, size.h - 74, size.w, size.h]] } }).map(p => ({ ...p, named: true }));
    const drawn = placed.map(p => {
      const el = document.createElement("button"), b = document.createElement("b");
      el.type = "button"; el.className = n.pin; b.textContent = String(p.count);
      el.append(...p.named ? [p.name + " "] : [], b);
      if (!p.named) el.dataset.dot = "";
      if (low && !inside) el.dataset.small = "";
      el.dataset.at = p.id;
      el.setAttribute("aria-pressed", String(p.on));
      el.setAttribute("aria-label", `${p.name} ${p.count}${unit}`);
      el.addEventListener("click", () => press.current(p.region, p.district));
      const at = lngLat({ x: view.x + (p.x - size.w / 2) / k, y: view.y + (p.y - size.h / 2) / k });
      return new maps.Marker({ map: m, position: new maps.LatLng(at.lat, at.lng), icon: { content: el, anchor: new maps.Point(0, 0) }, clickable: false, zIndex: p.on ? 4 : 2 });
    });
    return () => drawn.forEach(d => d.setMap(null));
  }, [maps, view, tags, inside, district, size, covered, desk, tight, low, away, only, orgName, orgCat, region, unit, !beside, !tone]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { box.current?.querySelectorAll<HTMLElement>("button[data-at]").forEach(el => el.toggleAttribute("data-lit", el.dataset.at === key)); }, [key, view, tags, tight, size]);

  const everyone = everywhere.filter(p => regionsOf(p).includes(nationwide)).length;
  return <div className={n.paper} data-desk={desk || undefined} data-firms={firms || undefined}>
    <div ref={box} className={n.naver} role="group" aria-label={inside ? `${region} 시·군·구` : "지역"}/>
    <div className={n.corner} data-side={!desk && !inside && !tight || undefined} style={{ top: covered + (tight ? 8 : 14) }}>
      {inside ? <button type="button" onClick={() => choose("", "")}>전체 지도 <b>{region}{district && ` ${district}`}</b></button>
        : !bare && <button type="button" aria-pressed={region === nationwide} onClick={() => pick(nationwide, "")}>전국 사업 <b>{everyone}</b></button>}
      {!tight && beside}
      {!!loose && !coarse && !tight && !pinned && <span>시·군·구 확인 전 <b>{loose}</b></span>}
      {away && !tight && <button type="button" data-round="" aria-label="처음 자리로" title="처음 자리로" onClick={() => setAgain(v => v + 1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg></button>}
    </div>
    {desk && <ZoomButtons map={map}/>}
  </div>;
}
