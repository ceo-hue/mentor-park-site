import { firstTel, type Institution } from "../support/institutions/institutions";
import type { Place } from "../support/near";
import { Icon } from "./Icon";
import { OrgMark } from "./OrgMark";
import { kmText, usePlace } from "./place";
import type { Atlas } from "./useAtlas";
import o from "./orgs.module.css";

/** 지도 위의 기관 하나 */
export function OrgCard({ org, atlas, count, close, sheet }: { /** 휴대폰: 지도 위가 아니라 목록의 첫 카드 */ sheet?: boolean; org: Institution; atlas: Atlas; /** 접수 중인 공고 */ count: number; close: () => void }) {
  const me = usePlace(), at = atlas.placeOf(org), km = me && at ? atlas.distance(me, at) : undefined, tel = firstTel(org.tel);
  return <section className={o.card} data-sheet={sheet || undefined} aria-label={"기관 " + org.name}>
    <header><OrgMark cat={org.cat} size={40}/>
      <div><small>{org.cat}</small><h3>{org.name}</h3></div>
      <button type="button" aria-label="기관 닫기" onClick={close}><Icon name="close" size={18}/></button></header>
    <p className={o.at}><b>{at ? at.region + (at.district && " " + at.district) : org.region}</b>{km !== undefined && <i>{km < 1 ? "내 지역" : kmText(km)}</i>}<span>공고 {count}건</span></p>
    {org.addr && <p className={o.addr}>{org.addr}</p>}
    <div className={o.go}>
      {tel && <a href={"tel:" + tel}>전화</a>}
      {org.home && <a href={org.home} target="_blank" rel="noopener noreferrer">홈페이지</a>}
      <a href={"https://map.naver.com/p/search/" + encodeURIComponent(atlas.plainName(org))} target="_blank" rel="noopener noreferrer">네이버 지도</a>
    </div>
  </section>;
}

/** 고른 시·군·구에 있는 기관들 */
export function OrgList({ place, orgs, pick, close, sheet }: { sheet?: boolean; place: Place; orgs: Institution[]; pick: (org: Institution) => void; close: () => void }) {
  return <section className={o.card + " " + o.many} data-sheet={sheet || undefined} aria-label={(place.district || place.region) + " 기관"}>
    <header><h3>{place.district || place.region} 기관 <b>{orgs.length}곳</b></h3><button type="button" aria-label="기관 닫기" onClick={close}><Icon name="close" size={18}/></button></header>
    <ul>{orgs.map(g => <li key={g.id}><button type="button" onClick={() => pick(g)}><OrgMark cat={g.cat}/><span><b>{g.name}</b><small>{g.cat}</small></span></button></li>)}</ul>
  </section>;
}

/** 고른 시·군·구의 기관 수. 누르면 목록이 열린다 */
export const OrgsButton = ({ count, open, press }: { count: number; open: boolean; press: () => void }) =>
  <button type="button" aria-pressed={open} onClick={press}>기관 <b>{count}</b></button>;
