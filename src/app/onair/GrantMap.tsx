import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Views } from "@/components/Views";
import { Icon } from "./Icon";
import { ToolSearch } from "./BoardFilters";
import { Chip, frontOf, MapStage, PlaceChip, toCard, type Stage } from "./MapStage";
import { PlacePicker } from "./PlacePicker";
import { placeName, useNear, usePlace } from "./place";
import { hostOf, type Item } from "./directory";
import type { Entry } from "../support/catalog";
import type { Place, Reach } from "../support/near";
import type { defaultGrants, filterGrants } from "./grantFilters";
import m from "./map.module.css";

const KoreaMap = dynamic(() => import("../support/KoreaMap"), { ssr: false });
const AroundMap = dynamic(() => import("../support/NaverMap"), { ssr: false });
const none: never[] = [];
type Found = ReturnType<typeof filterGrants>;
type Row = Found["filtered"][number] & { due?: string; reach?: Reach; km?: number };
type Conditions = typeof defaultGrants;

type Props = {
  found: Found;
  /** 마감 순 */
  sorted: Row[]; counts: Map<string, number>;
  conditions: Conditions; update: (next: Partial<Conditions>) => void; reset: () => void;
  query: string; search: (text: string) => void;
  /** 카드에 적을 이름, 받는 것, 남은 날 */
  words: (row: Row) => { type: string; get: string; left: string };
  heart: (item: Item) => ReactNode;
  catalog: Entry[]; chosen?: Item; go: (id?: string) => void; read: (item: Item) => ReactNode;
  stage: Stage; others: ReactNode; active: boolean;
};

const page = 12, noticeOf = (id: string) => id.slice(8);
const exact = (row: Row): Place | undefined => row.areas.length === 1 && (row.item.notice!.district || row.areas[0] === "세종") ? { region: row.areas[0], district: row.item.notice!.district } : undefined;

/** 휴대폰의 지원사업: 지도를 바탕에 두고, 카드를 넘기면 지도가 그 자리를 짚는다 */
export function GrantMap({ found, sorted, counts, conditions, update, reset, query, search, words, heart, catalog, chosen, go, read, stage, others, active }: Props) {
  const { sheet, setSheet } = stage;
  const place = usePlace(), near = useNear(!!place);
  const [around, setAround] = useState(true), [asking, setAsking] = useState(false), [home, setHome] = useState(0);
  const [limit, setLimit] = useState(page), [front, setFront] = useState<string>();
  const list = useRef<HTMLDivElement>(null), wanted = useRef<string>(undefined), tick = useRef(0);
  const close = !!place && !!near && around;

  const rows: Row[] = useMemo(() => close ? near.byDistance(sorted.map(r => ({ ...r, district: r.item.notice!.district })), place) : sorted, [close, near, place, sorted]);
  const spots = useMemo(() => {
    const tally = new Map<string, { place: Place; count: number }>();
    for (const row of rows) {
      const at = exact(row);
      if (!at) continue;
      const k = at.region + "|" + at.district, had = tally.get(k);
      if (had) had.count++; else tally.set(k, { place: at, count: 1 });
    }
    return [...tally.values()];
  }, [rows]);
  const tally = useMemo(() => { const n = new Map<string, number>(); for (const r of rows) if (r.reach) n.set(r.reach, (n.get(r.reach) ?? 0) + 1); return n; }, [rows]);

  // 주소나 지도로 연 공고도 목록에 보이게 한다
  const reached = Math.max(limit, 1 + rows.findIndex(r => r.item.id === chosen?.id));
  const shown = rows.slice(0, reached);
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
  useEffect(() => { if (!opened) list.current?.scrollTo({ left: 0, top: 0, behavior: "instant" }); }, [conditions, query, order]); // eslint-disable-line react-hooks/exhaustive-deps
  // 카드 줄과 목록을 오갈 때 보던 공고를 놓치지 않는다
  useEffect(() => { if (facing && !opened) toCard(list.current, facing, false); }, [sheet]); // eslint-disable-line react-hooks/exhaustive-deps

  function slide(next: Stage["sheet"]) { if (next === "peek" && chosen) { setFront(chosen.id); go(); } setSheet(next); }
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
    if (conditions.region !== "all") change({ region: "all", district: "", nation: false });
    setAround(true); setHome(n => n + 1);
  }

  const region = chosen?.notice ? chosen.notice.region.split(" · ")[0] : conditions.region === "all" ? "" : conditions.region;
  const district = chosen?.notice ? chosen.notice.district : conditions.district;
  const results = useMemo(() => { const on = new Set(found.filtered.map(r => r.item.id)); return catalog.filter(p => on.has("support:" + p.id)); }, [catalog, found.filtered]);
  const everywhere = useMemo(() => { const on = new Set(found.everywhere.map(r => r.item.id)); return catalog.filter(p => on.has("support:" + p.id)); }, [catalog, found.everywhere]);
  const facingId = Number(noticeOf(facing));
  const focus = useMemo(() => catalog.find(p => p.id === facingId && p.region !== "전국"), [catalog, facingId]);
  const groupOf = (r: Row) => close ? r.reach! : r.due!;
  const where = (r: Row) => r.item.notice!.district || r.item.notice!.region + (r.item.notice!.region === "전국" || r.areas.length > 1 ? "" : " 전체");

  return <>
    <MapStage label="지원사업" tone={place && around ? "paper" : undefined} sheet={sheet} setSheet={slide} scroll={list} onScroll={follow} switcher={stage.switcher}
      note={<>{active && <b>{rows.length}건 </b>}{close ? "가까운 순" : "마감 순"}</>}
      map={low => place && around ? near && <AroundMap me={place} spots={spots} at={facingRow && exact(facingRow)} covered={low ? 0 : 108} home={home}
          pick={p => { const row = rows.find(r => { const at = exact(r); return at?.region === p.region && at.district === p.district; }); if (row) { if (chosen) go(noticeOf(row.item.id)); else show(row.item.id); } }}/>
        : <div className={m.nation} data-near={region && region !== "전국" || undefined}><KoreaMap even spread whole={!!chosen} catalog={catalog} schools={none} campuses={none} results={results} everywhere={everywhere} quiet={false}
          region={region} district={district} focus={focus} select={p => go(String(p.id))} covered={false}
          choose={(r, d) => { if (chosen) go(); change({ region: (r || "all") as Conditions["region"], district: d, nation: !!r && r === conditions.region && conditions.nation }); }}/></div>}
      search={<ToolSearch label="지원사업 검색" placeholder="사업명·기관·지역 검색" value={query} onChange={v => { setLimit(page); setFront(undefined); if (chosen) go(); search(v); }}/>}
      chips={<>
        <PlaceChip name={place && placeName(place)} on={!!place && around} press={() => place && !around ? approach() : setAsking(true)}/>
        <Chip label="지원혜택" unit="건" options={found.benefitOptions} value={conditions.benefit} onChange={benefit => change({ benefit })}/>
        <Chip label="지원대상" unit="건" options={found.audienceOptions} value={conditions.audience} onChange={audience => change({ audience })}/>
        <button type="button" className={m.chip} data-on={conditions.rolling || undefined} aria-pressed={conditions.rolling} onClick={() => change({ rolling: !conditions.rolling })}><span>상시·수시</span></button>
      </>}
      tools={<>
        {conditions.region !== "all" && conditions.region !== "전국" && found.nationCount > 0 && <button type="button" className={m.also} aria-pressed={conditions.nation} onClick={() => change({ nation: !conditions.nation })}>전국 사업 함께 <b>{found.nationCount}</b></button>}
        {active && <button type="button" className={m.also} onClick={() => { setLimit(page); setFront(undefined); reset(); }}>초기화</button>}
        {place && around && <button type="button" className={m.round} aria-label="전국 지도" title="전국 지도" onClick={nation}><Icon name="map" size={21}/></button>}
        <button type="button" className={m.round} aria-label="내 위치로" title="내 위치로" onClick={approach}><Icon name="aim" size={21}/></button>
      </>}
      jump={close && near.reaches.filter(r => tally.get(r)).map(r => <button type="button" key={r} onClick={() => { if (chosen) go(); show(rows.find(x => x.reach === r)!.item.id); }}>{r} <b>{tally.get(r)}</b></button>)}>
      {!shown.length ? <div className={m.empty}><p role="status">조건에 맞는 공고가 없습니다.</p>{others}</div> : <ul>
        {shown.map((row, i) => {
          const { item } = row, w = words(row), group = groupOf(row), on = chosen?.id === item.id;
          const distance = row.reach === "내 지역" ? "내 지역" : row.km !== undefined ? Math.max(1, Math.round(row.km)) + "km" : "";
          if (sheet === "peek") return <li key={item.id} data-id={item.id} className={m.card} data-front={item.id === facing || undefined}>
            <button type="button" onClick={() => go(noticeOf(item.id))}>
              <span className={m.line}><i>{w.type}</i><em>{w.left}</em></span>
              <strong>{item.title}</strong>
              <span className={m.get}>{w.get}</span>
              <span className={m.at}><Icon name="pin" size={15}/><b>{where(row)}</b>{distance && <u>{distance}</u>}<span>{hostOf(item.notice!)}</span></span>
            </button>{heart(item)}</li>;
          return <li key={item.id} data-id={item.id} className={m.row} data-on={on || undefined}>
            {group !== (i ? groupOf(shown[i - 1]) : "") && <h3>{group}<b>{close ? tally.get(group) : counts.get(group)}건</b></h3>}
            <div>
              <button type="button" aria-expanded={on} onClick={() => go(on ? undefined : noticeOf(item.id))}>
                <span className={m.side}><b>{where(row)}</b>{distance && <i>{distance}</i>}</span>
                <span className={m.text}><strong>{item.title}</strong><span className={m.get}>{w.get}</span></span>
                <em>{w.left}</em>
              </button>{heart(item)}
            </div>
            {on && <div className={m.inside}><p className={m.host}><span>{hostOf(item.notice!)}</span><Views item={item.id}/></p>{read(item)}</div>}
          </li>;
        })}
      </ul>}
      {!!shown.length && sheet === "open" && others}
    </MapStage>
    {asking && <PlacePicker place={place} close={() => setAsking(false)} done={next => { if (next) { if (conditions.region !== "all") change({ region: "all", district: "", nation: false }); setAround(true); setHome(n => n + 1); setFront(undefined); } }}/>}
  </>;
}
