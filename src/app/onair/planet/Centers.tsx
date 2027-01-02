import { useEffect, useMemo, useState } from "react";
import type { Room, Space } from "@/lib/support/spaces";
import type { Entry } from "../../support/catalog";
import type { Place } from "../../support/near";
import { groupRooms, kindName, kindOf, pyeong, sizeText, spaceKinds, spaceName, wonText, type SpaceKind } from "../../support/spaces/range";
import { kmText, samePlace, useNear, usePlace } from "../place";
import { Choice, Empty, Hero, jump, Line, Local, Pages, Quick, Search, Segments, usePaged } from "./kit";
import { PlaceMap } from "./PlaceMap";
import s from "./planet.module.css";

const squash = (t: string) => t.toLowerCase().replace(/\s/g, "");
const nowhere: Place = { region: "", district: "" }, siteOf = (b: Space): Place => ({ region: b.region, district: b.district });
const factsOf = (b: Space) => [b.count ? `${b.seats ? "좌석" : "공간"} ${b.count}개` : "", b.size ? sizeText(b.size) : "", b.rent ? wonText(b.rent) + "부터" : "", b.free ?? ""].filter(Boolean).join(" · ");

/** 창업 공간: 샘플에 없던 메뉴를 같은 규칙으로 만들었다 */
export function Centers({ region = "" }: { region?: string }) {
  const [items, setItems] = useState<Space[]>(), [failed, setFailed] = useState(false);
  const [query, search] = useState(""), [kind, setKind] = useState<SpaceKind | "all">("all"), [picked, pick] = useState<Place>({ region, district: "" });
  const [opened, open] = useState<number>(), [pointed, point] = useState<number>(), [around, setAround] = useState(true);
  const place = usePlace(), mine = around && !picked.region ? place : undefined, near = useNear(!!mine);
  useEffect(() => {
    if (items || failed) return;
    const control = new AbortController();
    fetch("/support/spaces/list", { signal: control.signal }).then(r => { if (!r.ok) throw Error(); return r.json(); })
      .then((list: Space[]) => { if (!Array.isArray(list) || !list.length) throw Error(); setItems(list.sort((a, b) => (b.open ?? 0) - (a.open ?? 0) || (b.count ?? 0) - (a.count ?? 0))); })
      .catch(() => { if (!control.signal.aborted) setFailed(true); });
    return () => control.abort();
  }, [items, failed]);
  const words = useMemo(() => new Map(items?.map(b => [b.id, squash([b.region, b.name, b.building, b.address, b.category].join("|"))])), [items]);
  const terms = query.trim().split(/\s+/).map(squash).filter(Boolean), matches = items?.filter(b => terms.every(t => words.get(b.id)!.includes(t))) ?? [];
  const isHere = (b: Space) => !picked.region || b.region === picked.region && (!picked.district || b.district === picked.district);
  const wide = kind === "all" ? matches : matches.filter(b => kindOf(b.category) === kind), ids = wide.map(b => b.id).join();
  const pins = useMemo(() => wide.map(b => ({ id: b.id, name: b.name, links: [], ...siteOf(b) }) as unknown as Entry), [ids]); // eslint-disable-line react-hooks/exhaustive-deps
  const found = wide.filter(isHere);
  const list: (Space & { km?: number })[] = mine && near ? near.byDistance(found.map(b => ({ ...b, areas: [b.region] })), mine) : found;
  const spots = mine ? [...list.reduce((map, b) => { const k = b.region + b.district, had = map.get(k); if (had) had.count++; else map.set(k, { place: siteOf(b), count: 1 }); return map; }, new Map<string, { place: Place; count: number }>()).values()] : [];
  const { shown, ...pages } = usePaged(list, 10, JSON.stringify([query, kind, picked, !!mine]));
  const chosen = list.find(b => b.id === opened), lit = list.find(b => b.id === pointed);
  const regions = [...new Set(items?.map(b => b.region))].filter(Boolean).sort();
  const go = (next: Place) => { open(undefined); pick(next); }, type = (text: string) => { open(undefined); pick(nowhere); search(text); };
  const reset = () => { type(""); setKind("all"); };
  const options = [{ id: "all" as const, label: "전체" }, ...spaceKinds.map(id => ({ id, label: kindName[id], count: items ? matches.filter(b => isHere(b) && kindOf(b.category) === id).length : undefined }))];
  return <>
    <Local of="space"><button type="button" onClick={() => jump("listing")}>전체 공간</button></Local>
    <main>
      <Hero of="space" title={["우리 팀의", "첫 사무실."]}><Search label="센터 이름, 지역, 주소 검색" value={query} typing={type} done={() => jump("listing")}/>
        <Quick words={["성북", "판교", "창조경제", "대학교"]} pick={w => { type(w); jump("listing"); }}/></Hero>
      <section className={s.wrap + " " + s.block} id="listing" style={{ scrollMarginTop: 40 }}>
        <div className={s.heading}><h2>창업 공간 둘러보기</h2>{(!!query || kind !== "all" || !!picked.region) && <button type="button" className={s.link} onClick={reset}>초기화</button>}</div>
        <div className={s.filters}><div className={s.find}><Search bare label="공간 검색" value={query} typing={type}/></div>
          <Choice label="지역" first="모든 지역" options={[{ id: "", label: "" }, ...regions.map(id => ({ id, label: id }))]} value={picked.region} onChange={r => go({ region: r, district: "" })}/></div>
        <Segments label="센터 유형" options={options} value={kind} onChange={id => { open(undefined); setKind(id); }}/>
        <p className={s.summary} role="status">{items ? `총 ${list.length}곳${mine && near ? " · 가까운 순" : ""}` : failed ? <>창업 공간을 불러오지 못했습니다. <button type="button" className={s.link} onClick={() => setFailed(false)}>다시 시도</button></> : "불러오는 중…"}</p>
        <div className={s.two}>
          <div>{items && (shown.length ? <ul className={s.rows}>{shown.map(b => <Line key={b.id} id={"space:" + b.id} href={"/?tab=support&group=spaces&region=" + encodeURIComponent(b.region)} title={spaceName(b)} state={b.open ? `예약 가능 ${b.open}` : kindName[kindOf(b.category)]} live={!!b.open}
            date={b.km !== undefined ? kmText(b.km) : ""} get={factsOf(b)} small={[b.region, b.district].filter(Boolean).join(" ")} on={opened === b.id} press={() => open(opened === b.id ? undefined : b.id)} point={over => point(over ? b.id : undefined)}><Rooms space={b}/></Line>)}</ul>
            : <Empty><p>검색어를 바꾸거나 조건을 줄여 보세요.</p><button type="button" className={s.pill} onClick={reset}>조건 초기화</button></Empty>)}<Pages {...pages}/></div>
          <PlaceMap label="창업 공간 지도" bare unit="곳" pins={pins} picked={picked} choose={go} at={chosen && { ...siteOf(chosen), name: spaceName(chosen) }} lit={lit && siteOf(lit)} mine={near && mine} spots={spots}
            pick={p => { const b = list.find(x => samePlace(p, siteOf(x))); if (b) open(b.id); }} around={around} setAround={setAround}/>
        </div>
      </section>
    </main>
  </>;
}

/** 펼친 센터: 면적이 같은 호실끼리 묶은 줄 */
function Rooms({ space }: { space: Space }) {
  const [rooms, setRooms] = useState<Room[]>(), [failed, setFailed] = useState(false), [whole, setWhole] = useState(false);
  useEffect(() => {
    if (rooms || failed) return;
    const control = new AbortController();
    fetch("/support/spaces/rooms?building=" + space.id + (space.size || space.rent || space.free || space.open || space.seats ? "&ready" : ""), { signal: control.signal })
      .then(r => { if (!r.ok) throw Error(); return r.json(); }).then(setRooms).catch(() => { if (!control.signal.aborted) setFailed(true); });
    return () => control.abort();
  }, [space, rooms, failed]);
  const groups = rooms && groupRooms(rooms, space.category), way = "https://map.naver.com/p/search/" + encodeURIComponent(space.address.replace(/\s*\(.*$/, ""));
  return <>
    <dl className={s.facts}><dt>주소</dt><dd>{space.address} <a href={way} target="_blank" rel="noreferrer">길 찾기</a></dd></dl>
    {failed ? <p className={s.small}>호실을 불러오지 못했습니다. <button type="button" className={s.link} onClick={() => setFailed(false)}>다시 시도</button></p> : !groups ? <p className={s.small} role="status">호실 불러오는 중…</p> : !groups.length ? <p className={s.small}>등록된 호실이 없습니다.</p> : <>
      <ul className={s.room}>{groups.slice(0, whole ? undefined : 5).map(r => <li key={r.key}>
        <span><strong>{r.seat ? "좌석" : r.area ? `${Math.round(r.area)}㎡ · ${pyeong(r.area)}` : "면적 확인 전"}</strong><small>{r.names.length > 1 ? `${r.names[0]} 외 ${r.names.length - 1}` : r.names[0]}{r.open && " · 예약 가능"}</small></span>
        <span><strong>{r.rent ? wonText(r.rent) : r.free ? "무료" : "문의"}</strong>{!!r.deposit && <small>보증금 {wonText(r.deposit)}</small>}</span></li>)}</ul>
      {groups.length > 5 && !whole && <button type="button" className={s.link} style={{ marginTop: 12 }} onClick={() => setWhole(true)}>호실 더 보기</button>}
      <p className={s.small} style={{ marginTop: 12 }}>{groups.every(r => r.free) ? "빈자리는" : "빈자리와 임대료는"} 센터에서 확인합니다. 출처 창업진흥원</p></>}
    {space.home && <div className={s.actions} style={{ marginTop: 14 }}><a className={s.pill} href={space.home} target="_blank" rel="noopener noreferrer">센터 홈페이지 ↗</a></div>}
  </>;
}
