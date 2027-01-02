import dynamic from "next/dynamic";
import { createPortal } from "react-dom";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Orb } from "@/components/ui/Orb";
import type { Room, Space } from "@/lib/support/spaces";
import type { Entry } from "../support/catalog";
import { spaceName, groupRooms, kindName, kindOf, pyeong, sizeText, spaceKinds, wonText, type SpaceKind } from "../support/spaces/range";
import type { Place } from "../support/near";
import { ToolSearch } from "./BoardFilters";
import type { First } from "./First";
import { Icon } from "./Icon";
import { Chip, frontOf, MapStage, PlaceChip, toCard, type Stage } from "./MapStage";
import { PlacePicker } from "./PlacePicker";
import { kmText, placeName, samePlace, useNear, usePlace } from "./place";
import { WideTabs } from "./Origins";
import { Row, useHeld } from "./Row";
import g from "./grants.module.css";
import n from "../support/nearMap.module.css";
import m from "./map.module.css";
import o from "./offers.module.css";
import s from "./plaza.module.css";
import p from "./spaces.module.css";
import w from "./rows.module.css";

const AroundMap = dynamic(() => import("../support/NaverMap"), { ssr: false });
const NaverNation = dynamic(() => import("../support/NaverNation"), { ssr: false });
const KoreaMap = dynamic(() => import("../support/KoreaMap"), { ssr: false });
const none: never[] = [], nowhere: Place = { region: "", district: "" };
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
const siteOf = (b: Space): Place => ({ region: b.region, district: b.district });
/** 그 유형의 창업 공간 주소 */
const hrefOf = (b: Space) => "/?tab=support&group=spaces&region=" + encodeURIComponent(b.region);
const factsOf = (b: Space) => [b.count ? `${b.seats ? "좌석" : "공간"} ${b.count}개` : "", b.size ? sizeText(b.size) : "", b.rent ? wonText(b.rent) + "부터" : "", b.free ?? ""].filter(Boolean).join(" · ");

type Props = {
  active: boolean;
  /** 타이틀 줄의 검색 자리 */
  find?: HTMLElement | null;
  /** 주소로 받은 지역 */
  region?: string;
  stage?: Stage;
  /** 자료를 받기 전에 놓는 목록 */
  first?: First["spaces"];
};

/** 창업 공간: 왼쪽은 센터, 오른쪽은 그 자리. 센터를 누르면 호실이 그 자리에서 펼쳐진다 */
export function SpaceBoard({ active, find, region = "", stage, first }: Props) {
  const [items, setItems] = useState<Space[]>(), [failed, setFailed] = useState(false);
  const [query, search] = useState(""), [kind, setKind] = useState<SpaceKind | "all">("all");
  const [picked, pick] = useState<Place>({ region, district: "" });
  const [opened, open] = useState<number>(), [pointed, point] = useState<number>(), [limit, setLimit] = useState(page);
  const [asking, setAsking] = useState(false), [around, setAround] = useState(true), [home, setHome] = useState(0);
  const place = usePlace(), near = useNear(active && !!place), body = useRef<HTMLDivElement>(null);
  const hold = useHeld(body, opened === undefined ? undefined : String(opened), !stage);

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
  const isHere = (b: Space) => !picked.region || b.region === picked.region && (!picked.district || b.district === picked.district);
  const wide = kind === "all" ? matches : matches.filter(b => kindOf(b.category) === kind);
  const key = wide.map(b => b.id).join();
  const pins = useMemo(() => wide.map(b => ({ id: b.id, name: b.name, links: [], ...siteOf(b) }) as unknown as Entry), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const mine = around && !picked.region ? place : undefined, close = !!mine && !!near;
  const found = wide.filter(isHere);
  const list: (Space & { km?: number; reach?: string })[] = close ? near.byDistance(found.map(b => ({ ...b, areas: [b.region] })), mine) : found;
  const spots = close ? [...list.reduce((map, b) => { const k = b.region + b.district, had = map.get(k); if (had) had.count++; else map.set(k, { place: siteOf(b), count: 1 }); return map; }, new Map<string, { place: Place; count: number }>()).values()] : none;
  const options = [{ id: "all" as const, label: "전체", count: items ? matches.filter(isHere).length : first?.counts?.all ?? 0 }, ...spaceKinds.map(id => ({ id, label: kindName[id], count: items ? matches.filter(b => isHere(b) && kindOf(b.category) === id).length : first?.counts?.[id] ?? 0 }))];
  if (!active) return null;

  const chosen = list.find(b => b.id === opened), lit = list.find(b => b.id === pointed);
  function reset() { open(undefined); setLimit(page); }
  function go(next: Place) { reset(); pick(next); if (next.region) setAround(true); }
  /** 펼친 곳이 있는 시·군·구를 다시 누르면 그곳의 것만 본다 */
  const choose = (r: string, d: string) => go({ region: r, district: !d && chosen && r === chosen.region ? chosen.district : d });
  function approach() {
    if (!place) { setAsking(true); return; }
    if (!mine) go(nowhere);
    setAround(true); setHome(v => v + 1);
  }
  const at = chosen ? siteOf(chosen) : picked;
  const known = chosen && (chosen.district || chosen.region === "세종");
  const map = (covered: number, front?: Space) => {
    const facing = chosen ?? front, focus = facing && siteOf(facing);
    return mine ? near && <AroundMap desk={!stage} me={mine} spots={spots} covered={covered} home={home} at={focus && (focus.district || focus.region === "세종") ? focus : undefined} lit={lit && siteOf(lit)}
        pick={to => { const b = list.find(x => samePlace(to, siteOf(x))); if (b) open(b.id); }}/>
      : <NaverNation bare desk={!stage} covered={covered} everywhere={pins} unit="곳" region={at.region} district={at.district} choose={choose}
          org={known ? { name: chosen.name, cat: "창업보육센터" } : undefined} lit={known ? undefined : lit ? siteOf(lit) : focus}>
          {/* 네이버 지도를 받지 못했을 때 */}
          <div className={n.night}><div className={m.nation}><KoreaMap even spread flat catalog={pins} schools={none} campuses={none} results={pins} everywhere={pins} quiet={false}
            region={at.region} district="" select={e => choose(items?.find(b => b.id === e.id)?.region ?? "", "")} covered={false} choose={r => choose(r, "")}/></div></div>
        </NaverNation>;
  };
  const picker = asking && <PlacePicker place={place} close={() => setAsking(false)} done={next => { if (next) { go(nowhere); setAround(true); setHome(v => v + 1); } }}/>;
  const state = failed ? <p role="alert">창업 공간을 불러오지 못했습니다. <button type="button" onClick={() => setFailed(false)}>다시 시도</button></p>
    : !items ? <p role="status">불러오는 중…</p> : !list.length ? <p role="status">조건에 맞는 공간이 없습니다.</p> : null;
  const active2 = !!query || kind !== "all" || !!picked.region;
  const clear = () => { search(""); setKind("all"); go(nowhere); };
  const change = (text: string) => { reset(); pick(nowhere); search(text); };

  if (stage) return <>
    <SpaceStage {...{ stage, list, limit, setLimit, opened, open, state, options, kind, query, picked, place, close, map }} mine={!!mine}
      setKind={id => { reset(); setKind(id); }} search={change} approach={approach} ask={() => setAsking(true)} nation={() => { reset(); setAround(false); }} clear={active2 ? clear : undefined}/>
    {picker}
  </>;
  return <>
    {find && createPortal(<ToolSearch label="창업 공간 검색" placeholder="센터·지역·주소 검색" value={query} onChange={change}/>, find)}
    <div className={p.top}><WideTabs label="센터 유형" tabs={options} value={kind} onChange={id => { reset(); setKind(id); }}/></div>
    <div className={g.split + " " + p.board}>
      <div className={g.pane} role="region" aria-label="창업 공간 지도" data-at={opened ? "" : undefined}>
        <div className={g.around}>{map(0)}</div>
        {mine && <button type="button" className={g.mine} aria-label={"내 위치 " + placeName(mine) + ", 바꾸기"} onClick={() => setAsking(true)}><Icon name="pin" size={17}/>{placeName(mine)}</button>}
        <div className={g.tools}>
          {mine && <button type="button" onClick={() => { reset(); setAround(false); }}><Icon name="map" size={19}/>전국 지도</button>}
          <button type="button" aria-label="내 위치로" title="내 위치로" data-round={!!mine || undefined} onClick={approach}><Icon name="aim" size={mine ? 21 : 19}/>{!mine && "내 위치"}</button>
        </div>
      </div>
      <div ref={body} className={g.body}>
        {!items && !failed && first ? first.list : state ? <div className={o.note}>{state}</div> : <SpaceList list={list} limit={limit} more={() => setLimit(limit + page)} opened={opened} point={point}
          press={(id, row) => { hold(String(id), row); open(opened === id ? undefined : id); }}/>}
      </div>
    </div>
    {picker}
  </>;
}

type ListProps = { list: (Space & { km?: number })[]; limit: number; more: () => void; opened?: number; /** 펼치지 않았어도 보이게 둘 곳 */ keep?: number; press: (id: number, row: HTMLElement) => void; point?: (id?: number) => void };

/** 센터 한 줄씩. PC의 왼쪽과 휴대폰의 펼친 목록이 함께 쓴다 */
function SpaceList({ list, limit, more, opened, keep, press, point }: ListProps) {
  const shown = list.filter((b, i) => i < limit || b.id === (opened ?? keep));
  return <section className={w.panel} data-spaces aria-label="창업 공간 목록">
    <ul className={w.rows}>
      {shown.map(b => { const kind = kindOf(b.category), on = opened === b.id;
        return <Row key={b.id} id={String(b.id)} href={hrefOf(b)} title={spaceName(b)} mark={marks[kind]} get={factsOf(b)} badge={b.open ? `예약 가능 ${b.open}` : undefined} tone="live"
          place={placeText(b)} distance={b.km !== undefined && kmText(b.km)} who={kindName[kind]} on={on} press={row => press(b.id, row)} point={point && (over => point(over ? b.id : undefined))}><Rooms space={b}/></Row>; })}
    </ul>
    {list.length > shown.length && <button type="button" className={w.more} onClick={more}>더 보기<small>{shown.length} / {list.length}</small></button>}
  </section>;
}

type StageProps = {
  stage: Stage; list: (Space & { km?: number; reach?: string })[]; limit: number; setLimit: (fn: (v: number) => number) => void;
  opened?: number; open: (id?: number) => void; state: ReactNode;
  options: { id: SpaceKind | "all"; label: string; count: number }[]; kind: SpaceKind | "all"; setKind: (id: SpaceKind | "all") => void;
  query: string; search: (text: string) => void; picked: Place; place?: Place; mine: boolean; close: boolean;
  map: (covered: number, front?: Space) => ReactNode;
  approach: () => void; ask: () => void; nation: () => void; clear?: () => void;
};

/** 휴대폰: 지원사업, 투자사와 같은 구도 */
function SpaceStage({ stage, list, limit, setLimit, opened, open, state, options, kind, setKind, query, search, picked, place, mine, close, map, approach, ask, nation, clear }: StageProps) {
  const { sheet, setSheet } = stage;
  const [front, setFront] = useState<number>(), rail = useRef<HTMLDivElement>(null), tick = useRef(0);
  const setting = [kind, query, picked.region, picked.district, mine].join("|");
  const [was, setWas] = useState(setting);
  if (was !== setting) { setWas(setting); setFront(undefined); }
  useEffect(() => { rail.current?.scrollTo({ left: 0, top: 0, behavior: "instant" }); }, [setting]);
  useEffect(() => { const id = opened ?? front; if (id) toCard(rail.current, String(id), false); }, [sheet, opened]); // eslint-disable-line react-hooks/exhaustive-deps
  function slide(next: Stage["sheet"]) { if (next === "peek" && opened) { setFront(opened); open(undefined); } setSheet(next); }
  function follow() {
    cancelAnimationFrame(tick.current);
    tick.current = requestAnimationFrame(() => {
      const el = rail.current;
      if (!el) return;
      if (sheet !== "peek") return;
      setFront(Number(frontOf(el)) || undefined);
      if (el.scrollLeft + el.clientWidth * 3 > el.scrollWidth) setLimit(v => v < list.length ? v + page : v);
    });
  }
  const facing = list.find(b => b.id === front) ?? (close || picked.region ? undefined : list[0]);
  return <MapStage label="창업 공간" tone="paper" sheet={sheet} setSheet={slide} scroll={rail} onScroll={follow} switcher={stage.switcher}
    note={state ? null : <><b>{list.length}곳</b>{close && " 가까운 순"}</>}
    map={low => map(low ? 0 : 108, facing)}
    search={<ToolSearch label="창업 공간 검색" placeholder="센터·지역·주소 검색" value={query} onChange={search}/>}
    chips={<>
      <PlaceChip name={place && placeName(place)} on={mine} press={() => place && !mine ? approach() : ask()}/>
      <Chip label="센터 유형" unit="곳" options={options} value={kind} onChange={setKind}/>
    </>}
    tools={<>
      {clear && <button type="button" className={m.also} onClick={clear}>초기화</button>}
      {mine && <button type="button" className={m.round} aria-label="전국 지도" title="전국 지도" onClick={nation}><Icon name="map" size={21}/></button>}
      <button type="button" className={m.round} aria-label="내 위치로" title="내 위치로" onClick={approach}><Icon name="aim" size={21}/></button>
    </>}
    jump={<WideTabs label="센터 유형" tabs={options} value={kind} onChange={setKind}/>}>
    {state ? <div className={m.empty}>{state}</div> : sheet === "open" ? <SpaceList list={list} limit={limit} more={() => setLimit(v => v + page)} opened={opened} keep={front} press={id => open(opened === id ? undefined : id)}/> : <ul>
      {list.slice(0, limit).map(b => {
        return <li key={b.id} data-id={b.id} className={m.card} data-front={b === facing || undefined}>
          <button type="button" onClick={() => { open(b.id); setSheet("open"); }}>
            <span className={m.line}><i>{kindName[kindOf(b.category)]}</i>{!!b.open && <em>예약 가능 {b.open}</em>}</span>
            <strong>{spaceName(b)}</strong>
            <span className={m.get}>{factsOf(b)}</span>
            <span className={m.at}><Icon name="pin" size={15}/><b>{placeText(b)}</b>{b.km !== undefined && <u>{kmText(b.km)}</u>}</span>
          </button></li>;
      })}
    </ul>}
  </MapStage>;
}

const first = 6;
/** 펼친 센터: 주소와 길, 면적이 같은 호실끼리 묶은 표 */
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
  const map = "https://map.naver.com/p/search/" + encodeURIComponent(space.address.replace(/\s*\(.*$/, ""));
  return <div className={m.inside}>
    <div className={p.address}>
      <Icon name="pin" size={17}/><span>{space.address}</span>
      <a className={p.way} href={map} target="_blank" rel="noreferrer">길 찾기</a>
    </div>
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
  </div>;
}
