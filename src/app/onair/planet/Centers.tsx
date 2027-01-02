import { useEffect, useMemo, useState } from "react";
import type { Room, Space } from "@/lib/support/spaces";
import { groupRooms, kindName, kindOf, pyeong, sizeText, spaceKinds, spaceName, wonText, type SpaceKind } from "../../support/spaces/range";
import { kmText, useNear, usePlace } from "../place";
import { Card, NearButton } from "./Card";
import { Choice, Empty, Hero, jump, Pages, Search, Tiles, usePaged, useKit } from "./kit";
import { centerArt, centerIcon, vary } from "./themes";
import { Where } from "../Where";
import s from "./planet.module.css";

const squash = (t: string) => t.toLowerCase().replace(/\s/g, "");
const factsOf = (b: Space) => [b.count ? `${b.seats ? "좌석" : "공간"} ${b.count}개` : "", b.size ? sizeText(b.size) : "", b.rent ? wonText(b.rent) + "부터" : "", b.free ?? ""].filter(Boolean).join(" · ");

const order = ["서울", "경기", "인천", "부산", "대구", "광주", "대전", "울산", "세종", "강원", "충북", "충남", "전북", "전남", "경북", "경남", "제주"];
type Far = Space & { km?: number };
const pictured = (b: Space) => centerIcon(b.name, kindOf(b.category));

/** 창업 공간: 창업보육센터, 1인 창조기업처럼 센터 유형을 고르면 그 목록이 놓인다. 주소와 지도는 센터를 열면 그 안에 있다 */
export function Centers({ region: start = "" }: { region?: string }) {
  const { show } = useKit();
  const [items, setItems] = useState<Space[]>(), [failed, setFailed] = useState(false);
  const [query, search] = useState(""), [view, turn] = useState<SpaceKind | "all">("all"), [region, setRegion] = useState(start);
  const place = usePlace(), near = useNear(!!place);
  useEffect(() => {
    if (items || failed) return;
    const control = new AbortController();
    fetch("/support/spaces/list", { signal: control.signal }).then(r => { if (!r.ok) throw Error(); return r.json(); })
      .then((list: Space[]) => { if (!Array.isArray(list) || !list.length) throw Error(); setItems(list.sort((a, b) => (b.open ?? 0) - (a.open ?? 0) || (b.count ?? 0) - (a.count ?? 0))); })
      .catch(() => { if (!control.signal.aborted) setFailed(true); });
    return () => control.abort();
  }, [items, failed]);
  const words = useMemo(() => new Map(items?.map(b => [b.id, squash([b.region, b.name, b.building, b.address, b.category].join("|"))])), [items]);
  // 내 위치를 고르면 가까운 곳부터
  const found: Far[] = useMemo(() => {
    const terms = query.trim().split(/\s+/).map(squash).filter(Boolean), list = items?.filter(b => terms.every(t => words.get(b.id)!.includes(t)) && (!region || b.region === region)) ?? [];
    return place && near ? near.byDistance(list.map(b => ({ ...b, areas: [b.region] })), place) : list;
  }, [items, words, query, region, place, near]);
  const here = (id: SpaceKind | "all") => id === "all" ? found : found.filter(b => kindOf(b.category) === id);
  // 고른 유형에는 없고 다른 유형에 있으면 모두 보인다
  const now = here(view).length ? view : "all", list = here(now);
  const { shown, ...pages } = usePaged(place && near ? list : vary(list, pictured, list.length), 12, JSON.stringify([view, query, region, !!place]));
  const reset = () => { search(""); setRegion(""); };
  const card = (b: Far) => <Card key={b.id} id={"space:" + b.id} art={pictured(b)} href={"/?tab=support&group=spaces&region=" + encodeURIComponent(b.region)} act={() => show({ of: "space", space: b })}
    top={<>{!!b.open && <b>예약 가능 {b.open}</b>} {kindName[kindOf(b.category)]}</>} title={spaceName(b)} text={factsOf(b)} foot={[[b.region, b.district].filter(Boolean).join(" "), kmText(b.km)].filter(Boolean).join(" · ")}/>;
  return <>
    <main>
      <Hero of="space" title={["우리 팀의", "첫 사무실."]} slim><Search label="센터 이름, 지역, 주소 검색" value={query} typing={search} done={() => jump("listing")}/></Hero>
      <div className={s.wrap + " " + s.stop} id="listing">
        <Tiles label="센터 유형" value={now} unit="곳" options={(["all", ...spaceKinds] as const).map(id => ({ id, name: id === "all" ? "전체" : kindName[id], art: id === "all" ? "office" : centerArt[id], count: items ? here(id).length : undefined }))} onChange={id => turn((id || "all") as SpaceKind | "all")}/>
        <div className={s.pickers}><NearButton/>
          <Choice label="지역" first="모든 지역" options={[{ id: "", label: "" }, ...order.map(id => ({ id, label: id }))]} value={region} onChange={setRegion}/>
          {(!!query || !!region) && <button type="button" className={s.link} onClick={reset}>초기화</button>}</div>
        {failed ? <p className={s.summary}>창업 공간을 불러오지 못했습니다. <button type="button" className={s.link} onClick={() => setFailed(false)}>다시 시도</button></p> : !items ? <p className={s.summary} role="status">불러오는 중…</p>
          : <section className={s.deck} aria-label="창업 공간"><h2 className={s.srOnly}>창업 공간</h2><p className={s.srOnly} role="status">총 {list.length}곳</p>
            {shown.length ? <div className={s.shelf}>{shown.map(card)}</div> : <Empty><p>검색어를 바꾸거나 조건을 줄여 보세요.</p><button type="button" className={s.pill} onClick={reset}>조건 초기화</button></Empty>}
            <Pages {...pages}/></section>}
      </div>
    </main>
  </>;
}

/** 창에 띄우는 센터: 주소와 지도가 먼저 */
export function SpaceFacts({ space: b }: { space: Space }) {
  return <><p>{kindName[kindOf(b.category)]}</p><h2>{spaceName(b)}</h2>{factsOf(b) && <p className={s.lead}>{factsOf(b)}</p>}
    <Where spots={[{ region: b.region, district: b.district }]} address={b.address}/><Rooms space={b}/></>;
}

/** 센터의 호실: 면적이 같은 호실끼리 묶은 줄 */
function Rooms({ space }: { space: Space }) {
  const [rooms, setRooms] = useState<Room[]>(), [failed, setFailed] = useState(false), [whole, setWhole] = useState(false);
  useEffect(() => {
    if (rooms || failed) return;
    const control = new AbortController();
    fetch("/support/spaces/rooms?building=" + space.id + (space.size || space.rent || space.free || space.open || space.seats ? "&ready" : ""), { signal: control.signal })
      .then(r => { if (!r.ok) throw Error(); return r.json(); }).then(setRooms).catch(() => { if (!control.signal.aborted) setFailed(true); });
    return () => control.abort();
  }, [space, rooms, failed]);
  const groups = rooms && groupRooms(rooms, space.category);
  return <>
    {failed ? <p className={s.small}>호실을 불러오지 못했습니다. <button type="button" className={s.link} onClick={() => setFailed(false)}>다시 시도</button></p> : !groups ? <p className={s.small} role="status">호실 불러오는 중…</p> : !groups.length ? <p className={s.small}>등록된 호실이 없습니다.</p> : <>
      <ul className={s.room}>{groups.slice(0, whole ? undefined : 5).map(r => <li key={r.key}>
        <span><strong>{r.seat ? "좌석" : r.area ? `${Math.round(r.area)}㎡ · ${pyeong(r.area)}` : "면적 확인 전"}</strong><small>{r.names.length > 1 ? `${r.names[0]} 외 ${r.names.length - 1}` : r.names[0]}{r.open && " · 예약 가능"}</small></span>
        <span><strong>{r.rent ? wonText(r.rent) : r.free ? "무료" : "문의"}</strong>{!!r.deposit && <small>보증금 {wonText(r.deposit)}</small>}</span></li>)}</ul>
      {groups.length > 5 && !whole && <button type="button" className={s.link} style={{ marginTop: 12 }} onClick={() => setWhole(true)}>호실 더 보기</button>}
      <p className={s.small} style={{ marginTop: 12 }}>{groups.every(r => r.free) ? "빈자리는" : "빈자리와 임대료는"} 센터에서 확인합니다. 출처 창업진흥원</p></>}
    {space.home && <div className={s.actions} style={{ marginTop: 14 }}><a className={s.pill} href={space.home} target="_blank" rel="noopener noreferrer">센터 홈페이지 ↗</a></div>}
  </>;
}
