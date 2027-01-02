"use client";

import { Orb } from "@/components/ui/Orb";
import { money, type Firm } from "../support/investors/finder";
import { FirmPrograms } from "../support/investors/FirmPrograms";
import { contactOf, seatOf, type Offer } from "../support/investors/offers";
import type { Opportunity } from "../support/investors/profile";
import type { FirmRow } from "./firm-rows";
import { Beside, Where } from "./Where";
import m from "./map.module.css";
import o from "./offers.module.css";
import s from "./plaza.module.css";

/** 펼친 투자사: 운영하는 것, 투자 분야와 단계 */
export function FirmText({ row: { f, items, services, stage, sectors } }: { row: FirmRow }) {
  const seat = seatOf(f);
  return <div className={m.inside}><Beside>
    <dl className={o.facts}>
      <div><dt>투자 분야</dt><dd>{sectors.join(" · ") || "분야 미확인"}{f.focus && f.focus !== sectors.join(", ") && <small>{f.focus}</small>}</dd></div>
      <div><dt>투자 단계</dt><dd>{stage.label}{stage.source && <small>{stage.url ? <a href={stage.url} target="_blank" rel="noopener noreferrer">{stage.source}</a> : stage.source}</small>}</dd></div>
      {!!f.vc?.live && <div><dt>운용 펀드</dt><dd>{f.vc.live}개 · {money(f.vc.liveSize)}{f.vc.recent.map(r => <small key={r.name + r.date}>{r.name} · {r.date.replace("-", ".")}</small>)}</dd></div>}
      {f.lips && <div><dt>LIPS</dt><dd>운영사{f.lipsFocus && <small>{f.lipsFocus}</small>}</dd></div>}
    </dl>
    {seat && <Where spots={[seat]}/>}
    <FirmOffers firm={f} items={items} services={services}/>
    {f.home && <div className={o.act}><a className={s.cta} href={f.home} target="_blank" rel="noopener noreferrer">홈페이지<Orb/></a></div>}
    <p className={o.kept}>창업진흥원 · 한국벤처투자 공개 자료 · 온에어플래닛 정리</p>
  </Beside></div>;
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
