import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Orb } from "@/components/ui/Orb";
import { useViewed, Views } from "@/components/Views";
import { fields, regions, type Firm } from "../support/investors/finder";
import { placeText, seatOf, type Offer } from "../support/investors/offers";
import { FirmText } from "./FirmText";
import { BoardFilters } from "./BoardFilters";
import { firmFace, gist, offerFace } from "./faces";
import { branches, branchText, firmId, inBranch, spread, stepOf, steps, type Branch, type FirmRow } from "./firm-rows";
import { Icon } from "./Icon";
import { GrantBar } from "./Origins";
import { usePins } from "./pins";
import { Card, inOrder, Opened, page, Shelves } from "./Shelf";
import { Beside, Where } from "./Where";
import g from "./grants.module.css";
import m from "./map.module.css";
import o from "./offers.module.css";
import s from "./plaza.module.css";

const Seen = ({ id }: { id: string }) => { useViewed(id); return <Views item={id}/>; };

/** 고른 것. 화면을 오가도 남는다. whole은 모두 보는 갈래 */
export type Picks = { region: string; field: string; step: string; whole?: Branch };
export const nothing: Picks = { region: "", field: "all", step: "all" };
type Key = "region" | "field" | "step";
const checks: Record<Key, (r: FirmRow, v: string) => boolean> = {
  region: (r, v) => r.f.region === v,
  field: (r, v) => r.sectors.includes(v) || r.sectors.includes("전 분야"),
  step: (r, v) => stepOf(r) === v,
};
const keys = Object.keys(checks) as Key[], order = branches.map(b => b.id);
/** 카드 하나: 투자사이거나, 투자사가 여는 것 */
type One = { id: string; row?: FirmRow; offer?: Offer };

type BoardProps = {
  /** 모든 투자사 */ every: FirmRow[]; /** 검색어까지 거른 것 */ firms: FirmRow[]; offers: { program: Offer[]; service: Offer[] };
  /** 검색하는 중 */ searching: boolean; clear: () => void;
  /** 자료를 받기 전에 놓는 목록 */ first?: ReactNode; /** 프로그램 줄에 놓는 말 */ note?: ReactNode;
  picks: Picks; pick: (next: Picks) => void; heart: (item: { id: string; title: string }) => ReactNode;
  /** 주소로 연 투자사 */ start?: Firm; /** 펼친 투자사를 주소에 남긴다 */ tell: (firm?: Firm) => void;
};

/** 투자사: 프로그램, 서비스, 립스, 팁스, AC, VC, 기술지주가 한 줄씩. 카드를 누르면 내용과 지도가 그 줄 아래에 펼쳐진다 */
export function OfferBoard({ every, firms, offers, searching, clear, first, note, picks, pick, heart, start, tell }: BoardProps) {
  const body = useRef<HTMLDivElement>(null), [pins, toggle] = usePins("investors", order, body);
  const [key, setKey] = useState<string>(), [asked, ask] = useState(start), { whole } = picks;
  const byId = new Map(every.map(r => [r.f.id, r])), rowOf = (x: Offer) => x.firm && byId.get(x.firm.id);
  const isOn = (k: Key) => picks[k] !== nothing[k], fits = (r?: FirmRow, but?: Key) => keys.every(k => k === but || !isOn(k) || !!r && checks[k](r, picks[k]));
  // 핀을 꽂은 줄이 있으면 고르기와 검색은 그 줄에서만 찾는다. 아무것도 고르지 않았으면 모두 보이고, 핀 꽂은 줄이 먼저 온다
  const narrow = searching || keys.some(isOn), within = !whole && !!pins.length && narrow;

  const ones = (id: Branch): One[] => id === "program" || id === "service" ? offers[id].filter(x => fits(rowOf(x))).map(offer => ({ id: offer.id, offer, row: rowOf(offer) }))
    : firms.filter(r => inBranch(r.f, id) && fits(r)).map(row => cards.get(row.f.id)!);
  const cards = new Map(firms.map(row => [row.f.id, { id: firmId(row.f), row } as One]));
  const found = inOrder(branches.map(b => ({ ...b, items: ones(b.id), note: b.id === "program" ? note : undefined })), pins, within, whole);
  const spun = spread(found.map(x => x.items), page);
  // 검색으로 몇 곳만 나오면 같은 투자사를 줄마다 되풀이하지 않는다
  const list = found.map((x, i) => ({ ...x, items: whole ? x.items : spun[i].items })).filter((x, i) => within || !searching || !x.items.length || spun[i].fresh);

  const asking = asked && firmId(asked), home = asking && list.find(x => x.items.some(one => one.id === asking));
  const opened = key ?? (asking ? (home ? home.id : "lead") + "/" + asking : undefined);
  const told = every.find(r => opened?.endsWith("/" + firmId(r.f)))?.f, alone = opened?.startsWith("lead/") ? every.find(r => r.f.id === asked!.id) : undefined;
  useEffect(() => { if (every.length) tell(told); }, [told]); // eslint-disable-line react-hooks/exhaustive-deps
  function open(next?: string) { ask(undefined); setKey(next); }
  function change(next: Partial<Picks>) { open(); pick({ ...picks, ...next }); }
  /** 프로그램에서 그 투자사로 */
  function show(firm: Firm) { setKey(undefined); ask(firm); pick({ ...picks, whole: undefined }); }

  /** 고를 수 있는 것과 그 수. 투자사의 줄이 하나라도 있으면 투자사를 센다 */
  const scope = whole ? [whole] : pins.length ? pins : order;
  const pool = (ids: readonly Branch[]): (FirmRow | undefined)[] => {
    const of = ids.filter(id => id !== "program" && id !== "service");
    return of.length ? firms.filter(r => of.some(id => inBranch(r.f, id))) : ids.flatMap(id => offers[id as "program"].map(rowOf));
  };
  const unit = scope.some(id => id !== "program" && id !== "service") ? "곳" : scope.includes("program") ? "건" : "개";
  function options(k: Key, ids: readonly string[]) {
    const mine = pool(scope).filter(r => fits(r, k)), free = !whole && !searching && !keys.some(x => x !== k && isOn(x));
    return [{ id: nothing[k], label: "전체", count: free ? pool(order).length : mine.length }, ...ids.map(id => ({ id, label: id, count: mine.filter(r => r && checks[k](r, id)).length }))];
  }
  const close = () => open(), total = new Set(list.flatMap(x => x.items.map(one => one.id))).size;
  const noteOf = (x: One) => x.offer ? [x.offer.by, placeText(x.offer.firm), x.offer.badge].filter(Boolean).join(" · ") : [branchText(x.row!.f), x.row!.f.region].filter(Boolean).join(" · ");

  return <>
    <GrantBar lead head={<strong role="status">{within && `핀 ${pins.length}곳 · `}투자사와 프로그램 {total.toLocaleString()}개</strong>}>
      <BoardFilters art="resonance" slim label="지역" unit={unit} options={options("region", regions)} value={picks.region} onChange={region => change({ region })}/>
      <BoardFilters art="resonance" slim label="투자 분야" short="분야" unit={unit} options={options("field", fields)} value={picks.field} onChange={field => change({ field })}/>
      <BoardFilters art="resonance" slim label="투자 단계" short="단계" unit={unit} options={options("step", steps)} value={picks.step} onChange={step => change({ step })}/>
      {narrow && <button type="button" aria-label="초기화" title="초기화" onClick={() => { clear(); change(nothing); }}><Icon name="close" size={16}/></button>}
    </GrantBar>
    <div ref={body} className={g.body}>
      {!every.length ? first : <div className={g.folds} aria-live="polite">
        <Shelves body={body} list={list} pins={pins} pin={(id, button) => { if (narrow && !whole) open(); toggle(id as Branch, button); }} within={within} whole={whole} see={id => change({ whole: id as Branch | undefined })}
          opened={opened} open={open} turn={JSON.stringify([picks, searching && firms.length])} idOf={x => x.id} none={within ? "핀을 꽂은 곳에는 맞는 투자사가 없습니다." : "조건에 맞는 투자사가 없습니다."}
          lead={alone && <Opened id={opened} title={alone.f.name} note={noteOf({ id: "", row: alone })} close={close}><FirmText row={alone}/></Opened>}
          card={(x, _, hands) => x.offer ? <Card key={x.id} {...offerFace(x.offer, x.row, picks.field)} {...hands}/>
            : <Card key={x.id} {...firmFace(x.row!, picks.field)} {...hands} views={hands.on ? <Seen id={x.id}/> : <Views item={x.id}/>} heart={heart({ id: x.id, title: x.row!.f.name })}/>}
          inside={(x, shut) => <Opened title={x.offer?.title ?? x.row!.f.name} note={noteOf(x)} close={shut}>{x.offer ? <OfferText offer={x.offer} show={show}/> : <FirmText row={x.row!}/>}</Opened>}/>
      </div>}
    </div>
  </>;
}

/** 펼친 내용: 설명, 대상과 일정, 공식 안내와 운영하는 투자사 */
export function OfferText({ offer: x, show }: { offer: Offer; show: (firm: Firm) => void }) {
  const firm = x.firm, seat = seatOf(firm);
  return <div className={m.inside}><Beside>
    {/* 줄에 다 보인 설명은 되풀이하지 않는다 */}
    {x.text.replace(/\s/g, "") !== gist(x.text).replace(/\s/g, "") && <p className={o.about}>{x.text}</p>}
    {!!x.facts.length && <dl className={o.facts}>{x.facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
    {seat && <Where spots={[seat]}/>}
    <div className={o.act}>
      {x.url.startsWith("/") ? <Link className={s.cta} href={x.url} prefetch={false}>공고 보기<Orb/></Link>
        : <a className={s.cta} href={x.url} target="_blank" rel="noopener noreferrer">공식 사이트<Orb/></a>}
      {firm && <button type="button" onClick={() => show(firm)}>{firm.name} 보기</button>}
    </div>
  </Beside></div>;
}
