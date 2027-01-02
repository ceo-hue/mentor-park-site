import { createPortal } from "react-dom";
import { useEffect, useMemo, useRef, useState } from "react";
import { Orb } from "@/components/ui/Orb";
import type { Room, Space } from "@/lib/support/spaces";
import { spaceName, groupRooms, kindName, kindOf, pyeong, sizeText, spaceKinds, wonText, type SpaceKind } from "../support/spaces/range";
import { regions } from "../support/investors/finder";
import { BoardFilters, ToolSearch } from "./BoardFilters";
import type { First } from "./First";
import { Icon } from "./Icon";
import { PlacePicker } from "./PlacePicker";
import { kmText, placeName, useNear, usePlace } from "./place";
import { GrantBar, WideTabs } from "./Origins";
import { Row, useHeld } from "./Row";
import { Beside, Where } from "./Where";
import g from "./grants.module.css";
import m from "./map.module.css";
import o from "./offers.module.css";
import s from "./plaza.module.css";
import p from "./spaces.module.css";
import w from "./rows.module.css";

const page = 12;

const marks: Record<SpaceKind, string> = {
  창업보육센터: "M3 21h18M5 21V5l10-2v18M15 9h4v12M9 8h2M9 12h2M9 16h2",
  "1인창조기업지원센터": "M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M5 21q0-7 7-7t7 7",
  창조경제혁신센터: "M9 18h6M10 21h4M12 3a6 6 0 0 0-3 11v1h6v-1a6 6 0 0 0-3-11",
  중장년기술창업센터: "M4 8h16v11H4zM9 8V5h6v3M4 13h16",
  여성기업종합지원센터: "M12 14a5 5 0 1 0 0-10 5 5 0 0 0 0 10M12 14v7M9 18h6",
  기타: "M4 21V9l8-5 8 5v12zM9 21v-7h6v7",
};

const squash = (t: string) => t.toLowerCase().replace(/\s/g, "");
const placeText = (b: Space) => [b.region, b.district].filter(Boolean).join(" ");
/** 그 유형의 창업 공간 주소 */
const hrefOf = (b: Space) => "/?tab=support&group=spaces&region=" + encodeURIComponent(b.region);
const factsOf = (b: Space) => [b.count ? `${b.seats ? "좌석" : "공간"} ${b.count}개` : "", b.size ? sizeText(b.size) : "", b.rent ? wonText(b.rent).replaceAll(" ", "\u00a0") + "부터" : "", b.free ?? ""].filter(Boolean).join(" · ");

type Props = {
  active: boolean;
  /** 타이틀 줄의 검색 자리 */
  find?: HTMLElement | null;
  /** 주소로 받은 지역 */
  region?: string;
  /** 자료를 받기 전에 놓는 목록 */
  first?: First["spaces"];
};

/** 창업 공간: 센터를 누르면 그 자리에서 지도와 호실이 펼쳐진다 */
export function SpaceBoard({ active, find, region: asked = "", first }: Props) {
  const [items, setItems] = useState<Space[]>(), [failed, setFailed] = useState(false);
  const [query, search] = useState(""), [kind, setKind] = useState<SpaceKind | "all">("all"), [region, pick] = useState(asked);
  const [opened, open] = useState<number>(), [limit, setLimit] = useState(page), [asking, setAsking] = useState(false);
  const place = usePlace(), near = useNear(active && !!place), body = useRef<HTMLDivElement>(null);
  const hold = useHeld(body, opened === undefined ? undefined : String(opened));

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
  const terms = query.trim().split(/\s+/).map(squash).filter(Boolean);
  const matches = items?.filter(b => terms.every(t => words.get(b.id)!.includes(t))) ?? [];
  // 지역을 고르지 않았으면 내 위치에서 가까운 곳부터
  const mine = region ? undefined : place, close = !!mine && !!near;
  const ofKind = (b: Space) => kind === "all" || kindOf(b.category) === kind, isHere = (b: Space) => !region || b.region === region;
  const found = matches.filter(b => ofKind(b) && isHere(b));
  const list: (Space & { km?: number })[] = close ? near.byDistance(found.map(b => ({ ...b, areas: [b.region] })), mine) : found;
  const kinds = [{ id: "all" as const, label: "전체", count: items ? matches.filter(isHere).length : first?.counts?.all ?? 0 }, ...spaceKinds.map(id => ({ id, label: kindName[id], count: items ? matches.filter(b => isHere(b) && kindOf(b.category) === id).length : first?.counts?.[id] ?? 0 }))];
  const places = [{ id: "", label: "전체", count: matches.filter(ofKind).length }, ...regions.map(id => ({ id: id as string, label: id as string, count: matches.filter(b => ofKind(b) && b.region === id).length }))];
  if (!active) return null;

  function change(run: () => void) { open(undefined); setLimit(page); run(); }
  const state = failed ? <p role="alert">창업 공간을 불러오지 못했습니다. <button type="button" onClick={() => setFailed(false)}>다시 시도</button></p>
    : !items ? <p role="status">불러오는 중…</p> : !list.length ? <p role="status">조건에 맞는 공간이 없습니다.</p> : null;
  return <>
    {find && createPortal(<ToolSearch label="창업 공간 검색" placeholder="센터·지역·주소 검색" value={query} onChange={text => change(() => { pick(""); search(text); })}/>, find)}
    <GrantBar head={<WideTabs bare label="센터 유형" tabs={kinds} value={kind} onChange={id => change(() => setKind(id))}/>}>
      <button type="button" aria-haspopup="dialog" aria-pressed={!!mine} aria-label={place ? "내 위치 " + placeName(place) + (mine ? ", 바꾸기" : ", 가까운 순으로 보기") : "내 위치 고르기"}
        onClick={() => place && !mine ? change(() => pick("")) : setAsking(true)}><Icon name="pin" size={16}/>{place ? placeName(place) : "내 위치"}</button>
      <BoardFilters art="brain" slim label="지역" unit="곳" options={places} value={region} onChange={next => change(() => pick(next))}/>
      {(!!query || kind !== "all" || !!region) && <button type="button" aria-label="초기화" title="초기화" onClick={() => change(() => { search(""); setKind("all"); pick(""); })}><Icon name="close" size={16}/></button>}
    </GrantBar>
    <div ref={body} className={g.body}>
      {!items && !failed && first ? first.list : state ? <div className={o.note}>{state}</div> : <SpaceList list={list} limit={limit} more={() => setLimit(limit + page)} opened={opened}
        press={(id, row) => { hold(String(id), row); open(opened === id ? undefined : id); }}/>}
    </div>
    {asking && <PlacePicker place={place} close={() => setAsking(false)} done={next => { if (next) change(() => pick("")); }}/>}
  </>;
}

type ListProps = { list: (Space & { km?: number })[]; limit: number; more: () => void; opened?: number; press: (id: number, row: HTMLElement) => void };

/** 센터 한 줄씩 */
function SpaceList({ list, limit, more, opened, press }: ListProps) {
  const shown = list.filter((b, i) => i < limit || b.id === opened);
  return <section className={w.panel} data-spaces aria-label="창업 공간 목록">
    <ul className={w.rows}>
      {shown.map(b => { const kind = kindOf(b.category), on = opened === b.id;
        return <Row key={b.id} id={String(b.id)} href={hrefOf(b)} title={spaceName(b)} mark={marks[kind]} get={factsOf(b)} badge={b.open ? `예약 가능 ${b.open}` : undefined} tone="live"
          place={placeText(b)} distance={b.km !== undefined && kmText(b.km)} who={kindName[kind]} on={on} press={row => press(b.id, row)}><Rooms space={b}/></Row>; })}
    </ul>
    {list.length > shown.length && <button type="button" className={w.more} onClick={more}>더 보기<small>{shown.length} / {list.length}</small></button>}
  </section>;
}

const first = 6;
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
          {groups.slice(0, whole ? undefined : first).map(r => <li key={r.key}>
            <span className={p.box} aria-hidden="true"><i style={{ width: r.area ? Math.max(16, Math.sqrt(r.area / widest) * 100) + "%" : "28%" }} data-seat={r.seat || undefined}/></span>
            <span><strong>{r.seat ? "좌석" : r.area ? <>{Math.round(r.area)}㎡ <small>{pyeong(r.area)}</small></> : "면적 확인 전"}{r.open && <b>예약 가능</b>}</strong>
              <em title={r.names.join(", ")}>{r.names.length > 1 ? `${r.names[0]} 외 ${r.names.length - 1}` : r.names[0]}</em></span>
            <span><strong data-free={r.free || undefined}>{r.rent ? wonText(r.rent) : r.free ? "무료" : "문의"}</strong>{!!r.deposit && <em>보증금 {wonText(r.deposit)}</em>}</span>
          </li>)}
        </ul>
        {groups.length > first && !whole && <button type="button" onClick={() => setWhole(true)}>호실 {groups.slice(first).reduce((sum, r) => sum + r.names.length, 0)}개 더 보기</button>}
        <small>{groups.every(r => r.free) ? "빈자리는" : "빈자리와 임대료는"} 센터에서 확인합니다. 출처 창업진흥원</small>
      </div>}
    {space.home && <div className={o.act}><a className={s.cta} href={space.home} target="_blank" rel="noopener noreferrer">센터 홈페이지<Orb/></a></div>}
  </Beside></div>;
}
