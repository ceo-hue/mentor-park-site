import Link from "next/link";
import { useState } from "react";
import { Orb } from "@/components/ui/Orb";
import type { Firm } from "../support/investors/finder";
import { FirmPrograms } from "../support/investors/FirmPrograms";
import { contactOf, type Offer } from "../support/investors/offers";
import type { Opportunity } from "../support/investors/profile";
import { Icon } from "./Icon";
import o from "./offers.module.css";

const first = 5;
type ShelfProps = { label: string; unit: string; list: Offer[]; waiting?: boolean; retry?: () => void; show: (firm: Firm) => void };

/** 투자사가 여는 것의 목록. 줄을 누르면 그 자리에서 펼친다 */
export function OfferShelf({ label, unit, list, waiting, retry, show }: ShelfProps) {
  const [opened, open] = useState<string>(), [all, setAll] = useState(false);
  return <section className={o.shelf} aria-label={label} aria-busy={waiting}>
    <h3>{label} {!waiting && <b>{list.length}{unit}</b>}{retry && <button type="button" onClick={retry}>공고 다시 불러오기</button>}</h3>
    {waiting ? <p role="status">불러오는 중…</p> : <ul>
      {(all ? list : list.slice(0, first)).map(x => <li key={x.id} data-on={opened === x.id || undefined}>
        <button type="button" aria-expanded={opened === x.id} onClick={() => open(opened === x.id ? undefined : x.id)}>
          <span><strong>{x.title}</strong>{x.badge && <i data-live={x.badge === "접수 중" || undefined}>{x.badge}</i>}</span>
          <span><b>{x.by}</b>{x.text && <em>{x.text}</em>}</span>
        </button>
        {opened === x.id && <OfferText offer={x} show={show}/>}
      </li>)}
    </ul>}
    {!waiting && list.length > first && <button type="button" className={o.more} aria-expanded={all} onClick={() => setAll(!all)}>
      {all ? "접기" : `${label} 모두 보기`}<Icon name="down" size={16}/></button>}
  </section>;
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
