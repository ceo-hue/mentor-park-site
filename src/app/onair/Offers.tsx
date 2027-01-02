import dynamic from "next/dynamic";
import Link from "next/link";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { Orb } from "@/components/ui/Orb";
import { useViewed, Views } from "@/components/Views";
import { kinds, money, type Firm, type Kind } from "../support/investors/finder";
import { FirmPrograms } from "../support/investors/FirmPrograms";
import { contactOf, isIn, pinsOf, placeText, seatOf, type Offer } from "../support/investors/offers";
import type { Opportunity } from "../support/investors/profile";
import type { Entry } from "../support/catalog";
import type { Place } from "../support/near";
import { benefitOf, symbols } from "./benefits";
import { Icon } from "./Icon";
import { PlacePicker } from "./PlacePicker";
import { usePlace } from "./place";
import { Row, useHeld } from "./Row";
import n from "../support/nearMap.module.css";
import g from "./grants.module.css";
import m from "./map.module.css";
import o from "./offers.module.css";
import s from "./plaza.module.css";
import w from "./rows.module.css";

const KoreaMap = dynamic(() => import("../support/KoreaMap"), { ssr: false });
const NaverNation = dynamic(() => import("../support/NaverNation"), { ssr: false });
const none: never[] = [], nowhere: Place = { region: "", district: "" };
export const offerViews = [{ id: "program", label: "프로그램", unit: "건" }, { id: "service", label: "서비스", unit: "개" }] as const;
export type OfferView = (typeof offerViews)[number]["id"];

type MapProps = {
  /** 지역을 빼고 고른 것: 이름표의 수 */
  pins: Entry[]; unit: string;
  picked: Place; choose: (place: Place) => void;
  /** 펼친 것을 운영하는 곳: 지도가 다가간다 */
  opened?: Firm;
  /** 가리킨 것을 운영하는 곳 */
  lit?: Firm;
  /** 시·도까지만 세는 목록 */
  coarse?: boolean;
  covered: number; desk?: boolean;
};

/** 투자사의 네이버 지도. 시·군·구를 모르는 곳은 시·도까지만 짚는다 */
export function FirmMap({ pins, unit, picked, choose, opened, lit, coarse, covered, desk }: MapProps) {
  const seat = seatOf(opened), at = seat ?? picked;
  const exact = !!seat && (!!seat.district || seat.region === "세종");
  const here = pins.filter(p => !at.region || p.region === at.region);
  // 펼친 곳이 있는 시·군·구를 다시 누르면 그곳의 것만 본다
  const pick = (region: string, district: string) => choose({ region, district: !district && seat && region === seat.region ? seat.district : district });
  return <NaverNation firms desk={desk} covered={covered} everywhere={pins} unit={unit} region={at.region} district={at.district} choose={pick}
    coarse={coarse || !!seat && !exact} org={exact ? { name: opened!.name, cat: "금융·보증육성" } : undefined} lit={seat ? undefined : seatOf(lit)}>
    {/* 네이버 지도를 받지 못했을 때 */}
    <div className={n.night}><div className={m.nation}><KoreaMap even spread flat catalog={pins} schools={none} campuses={none} results={here} everywhere={pins} quiet={false}
      region={at.region} district="" select={p => pick(pins.find(x => x.id === p.id)?.region ?? "", "")} covered={false} choose={r => pick(r, "")}/></div></div>
  </NaverNation>;
}

export type FirmRow = { f: Firm; items: Opportunity[]; services: Offer[]; stage: { label: string; source: string }; sectors: string[] };
export type FirmView = OfferView | "firms";
const firmViews = ["program", "service", "firms"] as const satisfies readonly FirmView[];
export const firmId = (f: Firm) => "investor:" + f.id;
export const firmHref = (f: Firm) => "/support/investors?firm=" + f.id;
/** 그 투자사가 지금 운영하는 것. 지난 공고는 뺀다 */
export const ownOf = (r: FirmRow) => { const own = [...r.items.filter(i => i.status !== "마감").map(i => i.title), ...r.services.map(x => x.title)]; return own.length ? own[0] + (own.length > 1 ? ` 외 ${own.length - 1}` : "") : ""; };
export const focusOf = (r: FirmRow) => r.sectors.slice(0, 3).join(" · ") || "분야 미확인";
const kindMarks: Record<Kind, string> = { tips: symbols.biz, ac: "M12 21v-9M12 12q0-7-8-7q0 7 8 7M12 15q0-6 8-6q0 6-8 6M7 21h10", vc: symbols.investment };
/** 공고문에서 온 긴 설명은 첫 토막만 줄에 둔다 */
export const gist = (text: string) => text.replace(/^[\s\-·○❍□■▪•*]+/, "").split(/\s*[□■❍▪]\s*/)[0].replace(/[‧･ㆍ]/g, "·").replace(/\s+(?:\/\s*)?-\s+/g, " · ").replace(/(?:[\s,]*·\s+)+/g, " · ").trim();
const Seen = ({ id }: { id: string }) => { useViewed(id); return <Views item={id}/>; };

type TabsProps = {
  /** 고른 지역까지 거른 것 */
  offers: Record<OfferView, Offer[]>; firms: FirmRow[]; /** 유형을 고르기 전의 투자사 수 */ whole?: number;
  view: FirmView; setView: (view: FirmView) => void;
  opened?: string; /** 펼치지 않았어도 보이게 둘 줄 */ keep?: string; press: (id: string | undefined, row?: HTMLElement) => void; point?: (id?: string) => void;
  waiting?: boolean; retry?: () => void;
  /** 투자사 탭의 유형 고르기 */
  kinds?: ReactNode;
  heart: (item: { id: string; title: string }) => ReactNode;
  show: (firm: Firm) => void;
};

/** 투자사 화면의 흰 판 하나: 위는 프로그램, 서비스, 투자사 탭, 아래는 고른 것의 줄. PC의 왼쪽과 휴대폰의 펼친 목록이 함께 쓴다 */
export function FirmTabs({ offers, firms, whole = firms.length, view, setView, opened, keep, press, point, waiting, retry, kinds: picker, heart, show }: TabsProps) {
  const [more, setMore] = useState<Partial<Record<FirmView, number>>>({});
  const tabs = [...offerViews.map(v => ({ ...v, count: offers[v.id].length })), { id: "firms" as const, label: "투자사", unit: "곳", count: whole }];
  const held = view === "program" && (waiting || retry), now = tabs.find(t => t.id === view)!;
  const ids = view === "firms" ? firms.map(r => firmId(r.f)) : offers[view].map(x => x.id);
  // 펼친 것은 뒤에 있어도 보이게 한다
  const shown = Math.min(ids.length, Math.max(5 + (more[view] ?? 0), 1 + ids.indexOf(opened ?? keep ?? "")));
  if (!waiting && !retry && tabs.every(t => !t.count)) return <p className={o.note} role="status">조건에 맞는 투자사가 없습니다.</p>;
  return <section className={w.panel} data-violet data-firms={view === "firms" || undefined} aria-label={now.label}>
    <div className={w.tabs} role="group" aria-label="프로그램, 서비스, 투자사 전환">
      {tabs.map(t => <button key={t.id} type="button" aria-pressed={view === t.id} disabled={!t.count && view !== t.id && !(t.id === "program" && (waiting || retry))} onClick={() => setView(t.id)}>
        {t.label}{!(t.id === "program" && (waiting || retry)) && <b>{t.count}{t.unit}</b>}</button>)}
    </div>
    {view === "firms" && picker}
    {held ? <p className={w.blank} role="status">{waiting ? "프로그램을 불러오는 중…" : <>프로그램을 불러오지 못했습니다. <button type="button" onClick={retry}>다시 시도</button></>}</p>
      : !ids.length ? <p className={w.blank} role="status">조건에 맞는 {now.label}{view === "program" ? "이" : "가"} 없습니다.</p>
      : <ul className={w.rows}>
        {view !== "firms" ? offers[view].slice(0, shown).map(x => <Row key={x.id} id={x.id} href={x.url} title={x.title} mark={symbols[benefitOf({ name: x.title, form: "", benefit: x.text }).type]} get={gist(x.text)}
          badge={x.badge} tone={x.badge === "접수 중" ? "live" : undefined} place={placeText(x.firm)} who={x.by} on={opened === x.id}
          press={el => press(opened === x.id ? undefined : x.id, el)} point={point && (on => point(on ? x.id : undefined))}><OfferText offer={x} show={show}/></Row>)
        : firms.slice(0, shown).map(r => {
          const id = firmId(r.f), on = opened === id, mine = kinds.filter(k => r.f.kinds.includes(k.id));
          return <Row key={id} id={id} href={firmHref(r.f)} title={r.f.name} mark={kindMarks[mine[0]?.id ?? "ac"]} get={ownOf(r) || focusOf(r)} badge={r.stage.source ? r.stage.label : undefined}
            place={r.f.region || "지역 확인 전"} who={mine.map(k => k.label).join(" · ")} views={on ? <Seen id={id}/> : <Views item={id}/>} on={on}
            press={el => press(on ? undefined : id, el)} point={point && (over => point(over ? id : undefined))} heart={heart({ id, title: r.f.name })}><FirmText row={r}/></Row>;
        })}
      </ul>}
    {!held && ids.length > shown && <button type="button" className={w.more} onClick={() => setMore(was => ({ ...was, [view]: (was[view] ?? 0) + 10 }))}>더 보기<small>{shown} / {ids.length}</small></button>}
  </section>;
}

/** 펼친 투자사: 운영하는 것, 투자 분야와 단계 */
function FirmText({ row: { f, items, services, stage, sectors } }: { row: FirmRow }) {
  return <div className={m.inside}>
    <dl className={o.facts}>
      <div><dt>투자 분야</dt><dd>{sectors.join(" · ") || "분야 미확인"}</dd></div>
      <div><dt>투자 단계</dt><dd>{stage.label}{stage.source && <small>{stage.source}</small>}</dd></div>
      {!!f.vc?.live && <div><dt>운용 펀드</dt><dd>{f.vc.live}개 · {money(f.vc.liveSize)}</dd></div>}
    </dl>
    <FirmOffers firm={f} items={items} services={services}/>
    <div className={o.act}><Link className={s.cta} href={firmHref(f)} prefetch={false}>투자사 상세 보기<Orb/></Link></div>
  </div>;
}

type BoardProps = {
  /** 검색어까지 거른 것 */
  offers: Record<OfferView, Offer[]>; firms: FirmRow[]; every: FirmRow[];
  wide: boolean; waiting: boolean; retry?: () => void;
  view: FirmView; setView: (view: FirmView) => void;
  picked: Place; choose: (place: Place) => void;
  kind: Kind | "all"; select: (kind: Kind | "all") => void;
  heart: TabsProps["heart"];
};

/** PC 의 투자사: 왼쪽은 프로그램, 서비스, 투자사 탭, 오른쪽은 운영하는 곳의 지도 */
export function OfferBoard({ offers, firms, every, wide, waiting, retry, view, setView, picked, choose, kind, select, heart }: BoardProps) {
  const [opened, open] = useState<string>(), [pointed, point] = useState<string>(), [asking, setAsking] = useState(false);
  // 프로그램에서 넘어온 투자사는 목록의 맨 앞에 둔다
  const [lead, setLead] = useState<Firm>();
  const place = usePlace(), body = useRef<HTMLDivElement>(null);
  const hold = useHeld(body, opened);
  const size = { program: offers.program.length, service: offers.service.length, firms: firms.length };
  // 검색한 말이 다른 쪽에만 있으면 지도는 그쪽을 센다
  const now = wide && !waiting && !size[view] ? firmViews.find(v => size[v]) ?? view : view;
  const mine = (v: OfferView) => offers[v].filter(x => isIn(x.firm, picked));
  // 투자사는 시·도까지만 안다
  const near = firms.filter(r => isIn(r.f, { region: picked.region, district: "" }));
  const ofKind = (list: FirmRow[]) => kind === "all" ? list : list.filter(r => r.f.kinds.includes(kind));
  const listed = ofKind(near), results = lead ? [...every.filter(r => r.f.id === lead.id), ...listed.filter(r => r.f.id !== lead.id)] : listed;
  const whole = now === "firms" ? ofKind(firms).map(r => ({ firm: r.f })) : offers[now];
  const key = whole.map(x => x.firm?.id ?? 0).join();
  const pins = useMemo(() => pinsOf(whole), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const firmOf = (id?: string) => id ? offers.program.find(x => x.id === id)?.firm ?? offers.service.find(x => x.id === id)?.firm ?? every.find(r => firmId(r.f) === id)?.f : undefined;
  function go(next: Place) { open(undefined); setLead(undefined); choose(next); if (body.current && body.current.getBoundingClientRect().top < 0) body.current.scrollIntoView({ behavior: "instant" }); }
  function show(firm: Firm) { setLead(firm); select("all"); turn("firms"); open(firmId(firm)); }
  /** 탭을 바꾸면 펼친 것은 접는다. 투자사는 시·도까지만 고른다 */
  function turn(next: FirmView) { open(undefined); point(undefined); setView(next); if (next === "firms" && picked.district) choose({ ...picked, district: "" }); }
  const near0 = !!place && picked.region === place.region;
  const options = [{ id: "all" as const, label: "전체", count: near.length }, ...kinds.map(k => ({ id: k.id, label: k.label, count: near.filter(r => r.f.kinds.includes(k.id)).length }))];
  const program = mine("program"), service = mine("service");
  return <div className={g.split + " " + o.board}>
    <div className={g.pane} role="region" aria-label="운영하는 곳 지도" data-at={opened ? "" : undefined}>
      <div className={g.around}><FirmMap desk covered={0} pins={pins} unit={now === "firms" ? "곳" : offerViews.find(v => v.id === now)!.unit} coarse={now === "firms"} picked={picked}
        choose={next => go(now === "firms" ? { ...next, district: "" } : next)} opened={firmOf(opened)} lit={firmOf(pointed)}/></div>
      <div className={g.tools}><button type="button" aria-pressed={near0} onClick={() => place ? go(near0 ? nowhere : { region: place.region, district: "" }) : setAsking(true)}><Icon name="aim" size={19}/>{place?.region ?? "내 위치"}</button></div>
    </div>
    <div ref={body} className={g.body}>
      <div className={g.folds} aria-live="polite">
        <FirmTabs offers={{ program, service }} firms={results} whole={near.length} view={now} setView={next => { setLead(undefined); turn(next); }} opened={opened} point={point} waiting={waiting} retry={retry} heart={heart} show={show}
          press={(id, row) => { if (row) hold(row.dataset.id!, row); open(id); }}
          kinds={near.length > 5 && <div className={w.kinds} role="group" aria-label="투자사 유형">{options.map(x => <button key={x.id} type="button" aria-pressed={kind === x.id} disabled={!x.count && kind !== x.id}
            onClick={() => { open(undefined); setLead(undefined); select(x.id); }}>{x.label}<b>{x.count}</b></button>)}</div>}/>
      </div>
    </div>
    {asking && <PlacePicker place={place} close={() => setAsking(false)} done={next => { if (next) go({ region: next.region, district: "" }); }}/>}
  </div>;
}

/** 펼친 내용: 설명, 대상과 일정, 공식 안내와 운영하는 투자사 */
export function OfferText({ offer: x, show }: { offer: Offer; show: (firm: Firm) => void }) {
  const firm = x.firm;
  return <div className={m.inside}>
    {/* 줄에 다 보인 설명은 되풀이하지 않는다 */}
    {x.text.replace(/\s/g, "") !== gist(x.text).replace(/\s/g, "") && <p className={o.about}>{x.text}</p>}
    {!!x.facts.length && <dl className={o.facts}>{x.facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
    <div className={o.act}>
      {x.url.startsWith("/") ? <Link className={s.cta} href={x.url} prefetch={false}>공고 보기<Orb/></Link>
        : <a className={s.cta} href={x.url} target="_blank" rel="noopener noreferrer">공식 사이트<Orb/></a>}
      {firm && <button type="button" onClick={() => show(firm)}>{firm.name} 보기</button>}
    </div>
  </div>;
}

/** 한 투자사가 운영하는 것 모두 */
export function FirmOffers({ firm, items, services }: { firm: Firm; items: Opportunity[]; services: Offer[] }) {
  const contact = contactOf(firm);
  return <div className={o.firm}>
    {!!services.length && <section><h4>서비스</h4>{services.map(x => <div key={x.id} className={o.service}>
      <strong>{x.title}</strong>{x.badge && <i>{x.badge}</i>}<p>{x.text}</p>
      <a href={x.url} target="_blank" rel="noopener noreferrer">공식 사이트<Orb small/></a></div>)}</section>}
    {!!items.length && <section><h4>프로그램</h4><FirmPrograms items={items}/></section>}
    {contact && <section><h4>투자 문의</h4><div className={o.service}>
      <p>{contact.summary}</p>
      <a href={contact.url} target="_blank" rel="noopener noreferrer">문의 창구<Orb small/></a></div></section>}
  </div>;
}
