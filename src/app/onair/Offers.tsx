import dynamic from "next/dynamic";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { Orb } from "@/components/ui/Orb";
import type { Firm } from "../support/investors/finder";
import { FirmPrograms } from "../support/investors/FirmPrograms";
import { contactOf, isIn, pinsOf, placeText, seatOf, type Offer } from "../support/investors/offers";
import type { Opportunity } from "../support/investors/profile";
import type { Entry } from "../support/catalog";
import type { Place } from "../support/near";
import { Icon } from "./Icon";
import { PlacePicker } from "./PlacePicker";
import { usePlace } from "./place";
import n from "../support/nearMap.module.css";
import m from "./map.module.css";
import o from "./offers.module.css";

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

const first = 6, more = 12;
type BoardProps = {
  /** 검색어까지 거른 것 */
  offers: Record<OfferView, Offer[]>;
  waiting?: boolean; retry?: () => void;
  view: OfferView; setView: (view: OfferView) => void;
  picked: Place; choose: (place: Place) => void;
  show: (firm: Firm) => void;
};

/** PC 의 투자사 첫머리: 왼쪽은 프로그램과 서비스, 오른쪽은 그것을 운영하는 곳의 지도 */
export function OfferBoard({ offers, waiting, retry, view, setView, picked, choose, show }: BoardProps) {
  const [opened, open] = useState<string>(), [pointed, point] = useState<string>(), [limit, setLimit] = useState(first), [asking, setAsking] = useState(false);
  const place = usePlace(), top = useRef<HTMLElement>(null);
  // 검색한 말이 한쪽에만 있으면 그쪽을 보인다
  const other = view === "program" ? "service" : "program";
  const now = !waiting && !offers[view].length && offers[other].length ? other : view;
  const unit = offerViews.find(v => v.id === now)!.unit;
  const inside = (v: OfferView) => offers[v].filter(x => isIn(x.firm, picked));
  const list = inside(now), chosen = list.find(x => x.id === opened);
  const whole = offers[now], pins = useMemo(() => pinsOf(whole), [whole]);
  function go(next: Place) { open(undefined); setLimit(first); choose(next); }
  const mine = !!place && picked.region === place.region;
  return <div className={o.split}>
    <section ref={top} className={o.shelf} aria-label="투자사가 운영하는 것" aria-busy={waiting}>
      <div className={o.tabs}>
        {offerViews.map(v => <button key={v.id} type="button" aria-pressed={now === v.id} onClick={() => { setView(v.id); open(undefined); setLimit(first); }}>
          {v.label} {!(waiting && v.id === "program") && <b>{inside(v.id).length}{v.unit}</b>}</button>)}
      </div>
      {waiting && now === "program" ? <p role="status">불러오는 중…</p>
        : !list.length ? <p role="status">{retry && now === "program" ? <>공고를 불러오지 못했습니다. <button type="button" onClick={retry}>다시 시도</button></>
          : `${picked.district || picked.region}에서 운영하는 ${now === "program" ? "프로그램이" : "서비스가"} 없습니다.`}</p>
        : <ul onPointerLeave={() => point(undefined)}>
          {list.slice(0, limit).map(x => <li key={x.id} data-on={opened === x.id || undefined} onPointerEnter={() => point(x.id)}>
            <button type="button" aria-expanded={opened === x.id} onClick={() => open(opened === x.id ? undefined : x.id)}>
              <span><strong>{x.title}</strong>{x.badge && <i data-live={x.badge === "접수 중" || undefined}>{x.badge}</i>}</span>
              <span><u>{placeText(x.firm)}</u><b>{x.by}</b>{x.text && <em>{x.text}</em>}</span>
            </button>
            {opened === x.id && <OfferText offer={x} show={show}/>}
          </li>)}
        </ul>}
      {list.length > first && !(waiting && now === "program") && <div className={o.more}>
        {limit < list.length && <button type="button" onClick={() => setLimit(limit + more)}>더 보기<Icon name="down" size={16}/></button>}
        {limit > first && <button type="button" data-up="" onClick={() => { setLimit(first); open(undefined); top.current?.scrollIntoView({ block: "start", behavior: "instant" }); }}>접기<Icon name="down" size={16}/></button>}
      </div>}
    </section>
    <div className={o.map} role="region" aria-label="운영하는 곳 지도">
      <FirmMap desk covered={0} pins={pins} unit={unit} picked={picked} choose={go} opened={chosen?.firm} lit={list.find(x => x.id === pointed)?.firm}/>
      <button type="button" className={o.mine} aria-pressed={mine} onClick={() => place ? go(mine ? nowhere : { region: place.region, district: "" }) : setAsking(true)}><Icon name="aim" size={19}/>{place?.region ?? "내 위치"}</button>
    </div>
    {asking && <PlacePicker place={place} close={() => setAsking(false)} done={next => { if (next) go({ region: next.region, district: "" }); }}/>}
  </div>;
}

/** 펼친 내용: 설명, 대상과 일정, 공식 안내와 운영하는 투자사 */
export function OfferText({ offer: x, show }: { offer: Offer; show: (firm: Firm) => void }) {
  const firm = x.firm;
  return <div className={o.text}>
    {x.text && <p>{x.text}</p>}
    {!!x.facts.length && <dl>{x.facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
    <div className={o.go}>
      {x.url.startsWith("/") ? <Link href={x.url} prefetch={false}>공고 보기<Orb small/></Link>
        : <a href={x.url} target="_blank" rel="noopener noreferrer">공식 사이트<Orb small/></a>}
      {firm && <button type="button" onClick={() => show(firm)}>{firm.name}</button>}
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
