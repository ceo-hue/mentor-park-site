import dynamic from "next/dynamic";
import { useState } from "react";
import type { Entry } from "../../support/catalog";
import type { Place } from "../../support/near";
import { PlacePicker } from "../PlacePicker";
import { placeName, usePlace } from "../place";
import { Glyph } from "./kit";
import n from "../../support/nearMap.module.css";
import m from "../map.module.css";
import s from "./planet.module.css";

const AroundMap = dynamic(() => import("../../support/NaverMap"), { ssr: false });
const NaverNation = dynamic(() => import("../../support/NaverNation"), { ssr: false });
const KoreaMap = dynamic(() => import("../../support/KoreaMap"), { ssr: false });
const none: never[] = [], blue = "#0066cc";

type Props = {
  label: string; unit: string;
  /** 지역을 빼고 고른 것: 이름표의 수 */
  pins: Entry[];
  picked: Place; choose: (place: Place) => void;
  /** 펼친 것의 자리: 지도가 다가간다 */
  at?: Place & { name: string };
  /** 가리킨 것의 자리 */
  lit?: Place;
  /** 전국을 대상으로 하는 것이 없는 자료 */
  bare?: boolean; coarse?: boolean; firms?: boolean;
  /** 내 위치를 켰을 때: 내 주변의 수 */
  mine?: Place; spots: { place: Place; count: number }[]; pick?: (place: Place) => void;
  around: boolean; setAround: (on: boolean) => void;
};

/** 목록 옆의 네이버 지도. 내 위치를 켜면 가까운 곳부터 본다 */
export function PlaceMap({ label, unit, pins, picked, choose, at, lit, bare, coarse, firms, mine, spots, pick, around, setAround }: Props) {
  const place = usePlace(), [asking, setAsking] = useState(false), [home, setHome] = useState(0);
  const known = at && (at.district || at.region === "세종"), region = at?.region ?? picked.region, district = at?.district ?? picked.district;
  function near() { if (!place) setAsking(true); else { choose({ region: "", district: "" }); setAround(true); setHome(v => v + 1); } }
  return <div className={s.pane} role="region" aria-label={label}>
    <div>{mine ? <AroundMap desk tone={blue} me={mine} spots={spots} covered={0} home={home} at={known ? at : undefined} lit={lit} pick={p => pick?.(p)}/>
      : <NaverNation desk tone={blue} firms={firms} bare={bare} coarse={coarse} covered={0} everywhere={pins} unit={unit} region={region} district={district} lit={known ? undefined : lit}
        org={known ? { name: at.name, cat: "창업보육센터" } : undefined} choose={(r, d) => choose({ region: r, district: d })}>
        {/* 네이버 지도를 받지 못했을 때 */}
        <div className={n.night}><div className={m.nation}><KoreaMap even spread flat catalog={pins} schools={none} campuses={none} results={pins} everywhere={pins} quiet={false} region={region} district=""
          select={e => choose({ region: pins.find(x => x.id === e.id)?.region ?? "", district: "" })} covered={false} choose={r => choose({ region: r, district: "" })}/></div></div>
      </NaverNation>}</div>
    {mine ? <>
      <button type="button" className={s.near} aria-label={"내 위치 " + placeName(mine) + ", 바꾸기"} onClick={() => setAsking(true)}><Glyph name="aim"/>{placeName(mine)}</button>
      <button type="button" className={s.near} onClick={() => setAround(false)}><Glyph name="map"/>전국</button>
    </> : !around || !place ? <button type="button" className={s.near} onClick={near}><Glyph name="aim"/>내 위치</button> : <button type="button" className={s.near} onClick={near}><Glyph name="aim"/>{placeName(place)}</button>}
    <div className={s.borrow}>{asking && <PlacePicker place={place} close={() => setAsking(false)} done={next => { if (next) { choose({ region: "", district: "" }); setAround(true); setHome(v => v + 1); } }}/>}</div>
  </div>;
}
