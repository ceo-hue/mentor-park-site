import { createPortal } from "react-dom";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Orb } from "@/components/ui/Orb";
import type { Room, Space } from "@/lib/support/spaces";
import { groupRooms, kindName, kindOf, pyeong, spaceKinds, spaceName, wonText, type SpaceKind } from "../support/spaces/range";
import { regions } from "../support/investors/finder";
import { BoardFilters, ToolSearch } from "./BoardFilters";
import { spaceFace, spacePlace } from "./faces";
import { Icon } from "./Icon";
import { PlacePicker } from "./PlacePicker";
import { kmText, placeName, useNear, usePlace } from "./place";
import { GrantBar } from "./Origins";
import { usePins } from "./pins";
import { Card, inOrder, Opened, Shelves } from "./Shelf";
import { Beside, Where } from "./Where";
import g from "./grants.module.css";
import m from "./map.module.css";
import o from "./offers.module.css";
import s from "./plaza.module.css";
import p from "./spaces.module.css";

const squash = (t: string) => t.toLowerCase().replace(/\s/g, ""), count = (list: unknown[]) => list.length;
type Far = Space & { km?: number };

type Props = {
  active: boolean;
  /** 타이틀 줄의 검색 자리 */
  find?: HTMLElement | null;
  /** 주소로 받은 지역 */
  region?: string;
  /** 자료를 받기 전에 놓는 목록 */
  first?: ReactNode;
};

/** 창업 공간: 센터 유형마다 한 줄씩. 카드를 누르면 지도와 호실이 그 줄 아래에 펼쳐진다 */
export function SpaceBoard({ active, find, region: asked = "", first }: Props) {
  const [items, setItems] = useState<Space[]>(), [failed, setFailed] = useState(false);
  const [query, search] = useState(""), [region, pick] = useState(asked), [free, setFree] = useState(false), [whole, setWhole] = useState<SpaceKind>();
  const [opened, open] = useState<string>(), [asking, setAsking] = useState(false);
  const place = usePlace(), near = useNear(active && !!place), body = useRef<HTMLDivElement>(null), [pins, toggle] = usePins("spaces", spaceKinds, body);

  useEffect(() => {
    if (!active || items || failed) return;
    const control = new AbortController();
    fetch("/support/spaces/list", { signal: control.signal })
      .then(r => { if (!r.ok) throw Error(); return r.json(); })
      .then((list: Space[]) => { if (!Array.isArray(list) || !list.length) throw Error(); setItems(list.sort((a, b) => (b.open ?? 0) - (a.open ?? 0) || (b.count ?? 0) - (a.count ?? 0))); })
      .catch(() => { if (!control.signal.aborted) setFailed(true); });
    return () => control.abort();
  }, [active, items, failed]);

  const words = useMemo(() => new Map(items?.map(b => [b.id, squash([b.region, b.name, b.building, b.address, b.category].join("|"))])), [items]);
  if (!active) return null;
  const terms = query.trim().split(/\s+/).map(squash).filter(Boolean), matches = items?.filter(b => terms.every(t => words.get(b.id)!.includes(t))) ?? [];
  // 지역을 고르지 않았으면 내 위치에서 가까운 곳부터
  const mine = region ? undefined : place, isHere = (b: Space) => !region || b.region === region, isFree = (b: Space) => !free || !!b.open;
  const found = matches.filter(b => isHere(b) && isFree(b)), sorted: Far[] = mine && near ? near.byDistance(found.map(b => ({ ...b, areas: [b.region] })), mine) : found;
  // 핀을 꽂은 줄이 있으면 고르기와 검색은 그 줄에서만 찾는다
  const narrow = !!terms.length || !!region || free, within = !whole && !!pins.length && narrow;
  const list = inOrder(spaceKinds.map(id => ({ id, name: kindName[id], unit: "곳", items: sorted.filter(b => kindOf(b.category) === id) })), pins, within, whole);
  const inScope = (b: Space) => whole ? kindOf(b.category) === whole : !pins.length || pins.includes(kindOf(b.category)), pool = matches.filter(b => inScope(b) && isFree(b));
  const places = [{ id: "", label: "전체", count: count(terms.length || free || whole ? pool : items ?? []) }, ...regions.map(id => ({ id, label: id, count: count(pool.filter(b => b.region === id)) }))];

  function change(run: () => void) { open(undefined); run(); }
  return <>
    {find && createPortal(<ToolSearch label="창업 공간 검색" placeholder="센터·지역·주소 검색" value={query} onChange={text => change(() => { pick(""); search(text); })}/>, find)}
    <GrantBar lead head={<strong role="status">{within && `핀 ${pins.length}곳 · `}창업 공간 {count(list.flatMap(x => x.items))}곳</strong>}>
      <button type="button" aria-haspopup="dialog" aria-pressed={!!mine} aria-label={place ? "내 위치 " + placeName(place) + (mine ? ", 바꾸기" : ", 가까운 순으로 보기") : "내 위치 고르기"}
        onClick={() => place && !mine ? change(() => pick("")) : setAsking(true)}><Icon name="pin" size={16}/>{place ? placeName(place) : "내 위치"}</button>
      <BoardFilters art="brain" slim label="지역" unit="곳" options={places} value={region} onChange={next => change(() => pick(next))}/>
      <button type="button" aria-pressed={free} onClick={() => change(() => setFree(!free))}>예약 가능</button>
      {narrow && <button type="button" aria-label="초기화" title="초기화" onClick={() => change(() => { search(""); pick(""); setFree(false); })}><Icon name="close" size={16}/></button>}
    </GrantBar>
    <div ref={body} className={g.body}>
      {failed ? <p className={o.note} role="alert">창업 공간을 불러오지 못했습니다. <button type="button" onClick={() => setFailed(false)}>다시 시도</button></p>
        : !items ? first ?? <p className={o.note} role="status">불러오는 중…</p>
        : <div className={g.folds} aria-live="polite">
          <Shelves body={body} list={list} pins={pins} pin={(id, button) => { if (narrow && !whole) open(undefined); toggle(id as SpaceKind, button); }} within={within} whole={whole} see={id => change(() => setWhole(id as SpaceKind | undefined))}
            opened={opened} open={open} turn={JSON.stringify([query, region, free, mine])} idOf={b => String(b.id)} none={within ? "핀을 꽂은 곳에는 맞는 공간이 없습니다." : "조건에 맞는 공간이 없습니다."}
            card={(b, _, hands) => <Card key={b.id} {...spaceFace(b)} distance={kmText(b.km)} {...hands}/>}
            inside={(b, shut) => <Opened title={spaceName(b)} note={[kindName[kindOf(b.category)], spacePlace(b)].filter(Boolean).join(" · ")} close={shut}><Rooms space={b}/></Opened>}/>
        </div>}
    </div>
    {asking && <PlacePicker place={place} close={() => setAsking(false)} done={next => { if (next) change(() => pick("")); }}/>}
  </>;
}

const few = 6;
/** 펼친 센터: 지도와 주소, 면적이 같은 호실끼리 묶은 표 */
function Rooms({ space }: { space: Space }) {
  const [rooms, setRooms] = useState<Room[]>(), [failed, setFailed] = useState(false), [whole, setWhole] = useState(false);
  useEffect(() => {
    if (rooms || failed) return;
    const control = new AbortController();
    fetch("/support/spaces/rooms?building=" + space.id + (space.size || space.rent || space.free || space.open || space.seats ? "&ready" : ""), { signal: control.signal })
      .then(r => { if (!r.ok) throw Error(); return r.json(); }).then(setRooms)
      .catch(() => { if (!control.signal.aborted) setFailed(true); });
    return () => control.abort();
  }, [space, rooms, failed]);
  const groups = rooms && groupRooms(rooms, space.category), widest = Math.max(1, ...groups?.map(r => r.area ?? 0) ?? []);
  return <div className={m.inside}><Beside wide>
    <Where spots={[{ region: space.region, district: space.district }]} address={space.address}/>
    {failed ? <p role="alert">호실을 불러오지 못했습니다. <button type="button" className={p.way} onClick={() => setFailed(false)}>다시 시도</button></p>
      : !groups ? <p role="status">호실 불러오는 중…</p>
      : !groups.length ? <p>등록된 호실이 없습니다.</p>
      : <div className={p.rooms}>
        <ul aria-label="호실별 면적과 임대료">
          {groups.slice(0, whole ? undefined : few).map(r => <li key={r.key}>
            <span className={p.box} aria-hidden="true"><i style={{ width: r.area ? Math.max(16, Math.sqrt(r.area / widest) * 100) + "%" : "28%" }} data-seat={r.seat || undefined}/></span>
            <span><strong>{r.seat ? "좌석" : r.area ? <>{Math.round(r.area)}㎡ <small>{pyeong(r.area)}</small></> : "면적 확인 전"}{r.open && <b>예약 가능</b>}</strong>
              <em title={r.names.join(", ")}>{r.names.length > 1 ? `${r.names[0]} 외 ${r.names.length - 1}` : r.names[0]}</em></span>
            <span><strong data-free={r.free || undefined}>{r.rent ? wonText(r.rent) : r.free ? "무료" : "문의"}</strong>{!!r.deposit && <em>보증금 {wonText(r.deposit)}</em>}</span>
          </li>)}
        </ul>
        {groups.length > few && !whole && <button type="button" onClick={() => setWhole(true)}>호실 {groups.slice(few).reduce((sum, r) => sum + r.names.length, 0)}개 더 보기</button>}
        <small>{groups.every(r => r.free) ? "빈자리는" : "빈자리와 임대료는"} 센터에서 확인합니다. 출처 창업진흥원</small>
      </div>}
    {space.home && <div className={o.act}><a className={s.cta} href={space.home} target="_blank" rel="noopener noreferrer">센터 홈페이지<Orb/></a></div>}
  </Beside></div>;
}
