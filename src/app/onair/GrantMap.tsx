import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Views } from "@/components/Views";
import { Icon } from "./Icon";
import { MapSearch } from "./MapSearch";
import { OrgCard, OrgList, OrgsButton } from "./OrgCard";
import type { Atlas } from "./useAtlas";
import type { Institution } from "../support/institutions/institutions";
import { Chip, frontOf, MapStage, PlaceChip, toCard, type Stage } from "./MapStage";
import { PlacePicker } from "./PlacePicker";
import { exact, kmText, placeName, samePlace, spotsOf, useNear, usePlace } from "./place";
import { whoOf, type Item } from "./directory";
import { regionsOf, type Entry } from "../support/catalog";
import type { Place, Reach } from "../support/near";
import { Origins, OriginTitle, Shelf, useFolds } from "./Origins";
import { byOrigin, headsOf, kindsOf, originOf, type Origin } from "./origin-list";
import type { defaultGrants, filterGrants } from "./grantFilters";
import m from "./map.module.css";
import n from "../support/nearMap.module.css";

const KoreaMap = dynamic(() => import("../support/KoreaMap"), { ssr: false });
const AroundMap = dynamic(() => import("../support/NaverMap"), { ssr: false });
const NaverNation = dynamic(() => import("../support/NaverNation"), { ssr: false });
const none: never[] = [];
type Found = ReturnType<typeof filterGrants>;
type Row = Found["filtered"][number] & { reach?: Reach; km?: number };
type Conditions = typeof defaultGrants;

type Props = {
  found: Found;
  /** 마감 순 */
  sorted: Row[];
  conditions: Conditions; update: (next: Partial<Conditions>) => void; reset: () => void;
  query: string; search: (text: string) => void;
  /** 카드에 적을 이름, 받는 것, 남은 날 */
  words: (row: Row) => { type: string; get: string; left: string };
  heart: (item: Item) => ReactNode;
  catalog: Entry[]; chosen?: Item; go: (id?: string) => void; read: (item: Item) => ReactNode;
  stage: Stage; others: ReactNode; active: boolean;
  /** 지도에서 찾은 기관과 고른 시·군·구의 기관들 */
  orgs: { org?: Institution; atlas?: Atlas; there: Institution[]; many: boolean; setMany: (on: boolean) => void; toOrg: (org: Institution, searched?: boolean) => void; toPlace: (place: Place) => void; leave: () => void };
};

const page = 12, noticeOf = (id: string) => id.slice(8);

/** 휴대폰의 지원사업: 지도를 바탕에 두고, 카드를 넘기면 지도가 그 자리를 짚는다 */
export function GrantMap({ found, sorted, conditions, update, reset, query, search, words, heart, catalog, chosen, go, read, stage, others, active, orgs }: Props) {
  const { sheet, setSheet } = stage;
  const place = usePlace(), near = useNear(!!place);
  const [around, setAround] = useState(true), [asking, setAsking] = useState(false), [home, setHome] = useState(0);
  const [limit, setLimit] = useState(page), [front, setFront] = useState<string>();
  const list = useRef<HTMLDivElement>(null), wanted = useRef<string>(undefined), tick = useRef(0);
  const { org, atlas, there, many } = orgs;
  const nearby = !!place && around && !org, close = nearby && !!near;

  const rows: Row[] = useMemo(() => close ? near.byDistance(sorted.map(r => ({ ...r, district: r.item.notice!.district })), place) : sorted, [close, near, place, sorted]);
  const spots = useMemo(() => spotsOf(rows), [rows]);
  // 카드 줄은 마감 순이나 가까운 순, 펼친 목록은 기관별
  const groups = useMemo(() => byOrigin(rows), [rows]);
  const brief = sheet === "open" && !org && conditions.origin === "all";
  const [unfolded, turnFold] = useFolds(!!query.trim(), chosen && { id: chosen.id, origin: originOf(chosen.notice!.source) });
  const listed = sheet === "open" ? groups.sorted : rows;

  // 주소나 지도로 연 공고도 목록에 보이게 한다
  const reached = Math.max(limit, 1 + listed.findIndex(r => r.item.id === (chosen?.id ?? front)));
  const shown = brief ? headsOf(listed, page, chosen?.id ?? front) : listed.slice(0, reached);
  const facing: string = chosen?.id ?? (front && shown.some(r => r.item.id === front) ? front : shown[0]?.item.id ?? "");
  const facingRow = rows.find(r => r.item.id === facing);

  function widen(index: number) { setLimit(n => Math.max(n, index + 1 + page)); }
  function show(id: string) { wanted.current = id; setFront(id); widen(rows.findIndex(r => r.item.id === id)); }
  // 목록이 그려지고 펼친 공고가 닫힌 뒤에 고른 카드로 옮긴다
  useEffect(() => { const id = wanted.current; if (id && !chosen) { wanted.current = undefined; toCard(list.current, id); } });
  const opened = chosen?.id;
  useEffect(() => { if (opened) { wanted.current = undefined; setSheet("open"); const f = requestAnimationFrame(() => toCard(list.current, opened, false)); return () => cancelAnimationFrame(f); } }, [opened, setSheet, close]);
  // 조건이나 차례가 바뀌면 첫 카드부터
  const order = close ? "near" : "due";
  useEffect(() => { if (!opened) list.current?.scrollTo({ left: 0, top: 0, behavior: "instant" }); }, [conditions, query, order, org]); // eslint-disable-line react-hooks/exhaustive-deps
  // 카드 줄과 목록을 오갈 때 보던 공고를 놓치지 않는다
  useEffect(() => { if (facing && !opened) toCard(list.current, facing, false); }, [sheet]); // eslint-disable-line react-hooks/exhaustive-deps

  function slide(next: Stage["sheet"]) { if (next === "peek") orgs.setMany(false); if (next === "peek" && chosen) { setFront(chosen.id); go(); } setSheet(next); }
  function follow() {
    cancelAnimationFrame(tick.current);
    tick.current = requestAnimationFrame(() => {
      const el = list.current;
      if (!el) return;
      if (sheet === "peek") { setFront(frontOf(el)); if (el.scrollLeft + el.clientWidth * 3 > el.scrollWidth) setLimit(n => n < rows.length ? n + page : n); }
      else if (el.scrollTop + el.clientHeight * 2 > el.scrollHeight) setLimit(n => n < rows.length ? n + page : n);
    });
  }
  function change(next: Partial<Conditions>) { setLimit(page); setFront(undefined); update(next); }
  function nation() { setAround(false); }
  function approach() {
    if (!place) { setAsking(true); return; }
    if (org || conditions.region !== "all") change({ region: "all", district: "", nation: false });
    setAround(true); setHome(n => n + 1);
  }

  const site = org && atlas?.placeOf(org);
  const region = chosen?.notice ? chosen.notice.region.split(" · ")[0] : org ? site?.region ?? (org.region && org.region !== "전국" ? org.region : "") : conditions.region === "all" ? "" : conditions.region;
  const district = chosen?.notice ? chosen.notice.district : org ? site?.district ?? "" : conditions.district;
  const pinned = !chosen && site ? org : undefined;
  const results = useMemo(() => { const on = new Set(found.filtered.map(r => r.item.id)); return catalog.filter(p => on.has("support:" + p.id)); }, [catalog, found.filtered]);
  const everywhere = useMemo(() => { const on = new Set(found.everywhere.map(r => r.item.id)); return catalog.filter(p => on.has("support:" + p.id)); }, [catalog, found.everywhere]);
  const facingId = Number(noticeOf(facing));
  const focus = useMemo(() => catalog.find(p => p.id === facingId && p.region !== "전국"), [catalog, facingId]);
  function pickPlace(r: string, d: string) {
    if (chosen) go();
    change({ region: (r || "all") as Conditions["region"], district: d, nation: !!r && r === conditions.region && conditions.nation });
  }
  function toOrigin(origin: Origin | "all") { if (chosen) go(); change({ origin }); }
  const awayOf = (r: Row) => r.reach === "내 지역" ? "내 지역" : kmText(r.km);
  const where = (r: Row) => r.item.notice!.district || r.item.notice!.region + (r.item.notice!.region === "전국" || r.areas.length > 1 ? "" : " 전체");

  const cardOf = (row: Row) => {
    const { item } = row, w = words(row), distance = awayOf(row), on = chosen?.id === item.id;
    return <li key={item.id} data-id={item.id} className={m.card} data-front={item.id === facing || undefined} data-on={on || undefined}>
      <button type="button" aria-expanded={sheet === "open" ? on : undefined} onClick={() => go(on ? undefined : noticeOf(item.id))}>
        <span className={m.line}><i>{w.type}</i><em>{w.left}</em></span>
        <strong>{item.title}</strong>
        <span className={m.get}>{w.get}</span>
        <span className={m.at}><Icon name="pin" size={15}/><b>{where(row)}</b>{distance && <u>{distance}</u>}<span>{whoOf(item.notice!)}</span></span>
      </button>{heart(item)}</li>;
  };

  return <>
    <MapStage label="지원사업" tone="paper" sheet={sheet} setSheet={slide} scroll={list} onScroll={follow} switcher={stage.switcher}
      note={many ? null : <><b>{rows.length}건 </b>{brief ? "" : close ? "가까운 순" : "마감 순"}</>}
      map={low => nearby ? near && <AroundMap me={place} spots={spots} at={facingRow && exact(facingRow)} covered={low ? 0 : 108} home={home}
          pick={p => { const row = rows.find(r => samePlace(p, exact(r))); if (row) { if (chosen) go(noticeOf(row.item.id)); else show(row.item.id); } }}/>
        : <NaverNation everywhere={everywhere} region={region} district={district} covered={low ? 0 : 108} choose={pickPlace} org={pinned}
          beside={!org && !chosen && there.length > 0 && <OrgsButton count={there.length} open={many} press={() => { orgs.setMany(true); setSheet("open"); }}/>}
          lit={!org && focus ? { region: regionsOf(focus)[0], district: regionsOf(focus).length > 1 ? "" : focus.district } : undefined}>
          {/* 네이버 지도를 받지 못했을 때 */}
          <div className={n.night}><div className={m.nation} data-near={region && region !== "전국" || undefined}><KoreaMap even spread whole={!!chosen} catalog={catalog} schools={none} campuses={none} results={results} everywhere={everywhere} quiet={false}
          region={region} district={district} focus={focus} select={p => go(String(p.id))} covered={false}
          choose={pickPlace}/></div></div></NaverNation>}
      search={<MapSearch value={query} onChange={v => { setLimit(page); setFront(undefined); search(v); }}
        toPlace={p => { setLimit(page); setFront(undefined); setAround(false); orgs.toPlace(p); }} toOrg={o => { setLimit(page); setFront(undefined); orgs.toOrg(o, true); }}/>}
      chips={<>
        <PlaceChip name={place && placeName(place)} on={nearby} press={() => place && !nearby ? approach() : setAsking(true)}/>
        <Chip label="지원혜택" unit="건" options={found.benefitOptions} value={conditions.benefit} onChange={benefit => change({ benefit })}/>
        <Chip label="지원대상" unit="건" options={found.audienceOptions} value={conditions.audience} onChange={audience => change({ audience })}/>
        <button type="button" className={m.chip} data-on={conditions.rolling || undefined} aria-pressed={conditions.rolling} onClick={() => change({ rolling: !conditions.rolling })}><span>상시·수시</span></button>
      </>}
      tools={<>
        {conditions.region !== "all" && conditions.region !== "전국" && found.nationCount > 0 && <button type="button" className={m.also} aria-pressed={conditions.nation} onClick={() => change({ nation: !conditions.nation })}>전국 사업 함께 <b>{found.nationCount}</b></button>}
        {active && <button type="button" className={m.also} onClick={() => { setLimit(page); setFront(undefined); reset(); }}>초기화</button>}
        {nearby && <button type="button" className={m.round} aria-label="전국 지도" title="전국 지도" onClick={nation}><Icon name="map" size={21}/></button>}
        <button type="button" className={m.round} aria-label="내 위치로" title="내 위치로" onClick={approach}><Icon name="aim" size={21}/></button>
      </>}
      jump={!many && !org && <Origins options={found.originCounts} value={conditions.origin} onChange={toOrigin}/>}>
      {many && there.length > 0 && sheet === "open" ? <OrgList place={{ region: conditions.region, district: conditions.district }} orgs={there} sheet
        pick={o => { orgs.toOrg(o); setSheet("peek"); }} close={() => { orgs.setMany(false); setSheet("peek"); }}/>
      : !shown.length && !org ? <div className={m.empty}><p role="status">조건에 맞는 공고가 없습니다.</p>{others}</div> : brief ? [...groups.counts].map(([id, count]) => {
        const cards = shown.filter(r => r.origin === id), now = cards.find(r => r.item.id === chosen?.id)?.item;
        return <Shelf key={id} id={id} count={count} shown={cards.length} first={cards[0]?.item.id} rail={m.shelf}
          kinds={kindsOf(rows.filter(r => r.origin === id))} unfolded={unfolded.has(id)} fold={() => { turnFold(id); if (now) go(); }} all={() => toOrigin(id)}
          open={now && { title: now.title, close: () => go(), body: <div className={m.inside}><p className={m.host}><span>{whoOf(now.notice!)}</span><Views item={now.id}/></p>{read(now)}</div> }}>
          {cards.map(cardOf)}
        </Shelf>;
      }) : <ul key={org?.id ?? ""}>
        {org && atlas && <li className={sheet === "peek" ? m.site : undefined}><OrgCard key={org.id} sheet org={org} atlas={atlas} count={rows.length} close={() => { orgs.leave(); setSheet("peek"); }}/></li>}
        {shown.map((row, i) => {
          const { item } = row, w = words(row), on = chosen?.id === item.id;
          const distance = awayOf(row);
          if (sheet === "peek") return cardOf(row);
          return <li key={item.id} data-id={item.id} className={m.row} data-on={on || undefined}>
            {row.origin !== shown[i - 1]?.origin && <OriginTitle id={row.origin} count={groups.counts.get(row.origin)} className=""/>}
            <div>
              <button type="button" aria-expanded={on} onClick={() => go(on ? undefined : noticeOf(item.id))}>
                <span className={m.side}><b>{where(row)}</b>{distance && <i>{distance}</i>}</span>
                <span className={m.text}><strong>{item.title}</strong><span className={m.get}>{w.get}</span></span>
                <em>{w.left}</em>
              </button>{heart(item)}
            </div>
            {on && <div className={m.inside}><p className={m.host}><span>{whoOf(item.notice!)}</span><Views item={item.id}/></p>{read(item)}</div>}
          </li>;
        })}
      </ul>}
      {!!shown.length && sheet === "open" && !many && others}
    </MapStage>
    {asking && <PlacePicker place={place} close={() => setAsking(false)} done={next => { if (next) { if (org || conditions.region !== "all") change({ region: "all", district: "", nation: false }); setAround(true); setHome(n => n + 1); setFront(undefined); } }}/>}
  </>;
}
