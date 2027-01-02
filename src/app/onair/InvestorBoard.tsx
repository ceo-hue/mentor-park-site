import { useLoginView } from "@/components/member/LoginLink";
import { createPortal } from "react-dom";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { regions, type Data, type Extras, type Firm } from "../support/investors/finder";
import { useFirmPrograms } from "../support/investors/FirmPrograms";
import { programOffers, serviceOffers, withIr, withSeats } from "../support/investors/offers";
import { firmRows, isBranch } from "./firm-rows";
import { ToolSearch } from "./BoardFilters";
import { MenuHead, Switcher } from "./MenuHead";
import type { Seats } from "../support/investors/seats";
import { nothing, OfferBoard, type Picks } from "./Offers";
import o from "./offers.module.css";
import c from "./sections.module.css";

export const boards = [["home", "지원사업"], ["investors", "투자사"], ["spaces", "창업 공간"]] as const;
export type Board = (typeof boards)[number][0];
type SwitchProps = {
  board: Board;
  change: (board: Board) => void;
  /** 지금 목록의 검색창이 들어올 자리 */
  find: (slot: HTMLElement | null) => void;
};

const names = boards.map(([id,label])=>({id,label}));
/** 지원사업 · 투자사 · 창업 공간의 머리줄 */
export const SupportSwitch=({board, change, find}: SwitchProps)=>
  <MenuHead name={boards.find(b=>b[0]===board)![1]} slot={find}
    pick={<Switcher label="지원사업, 투자사, 창업 공간 전환" options={names} value={board} onChange={change} sky={board==="investors"?"nebula":undefined}/>}/>;

type Props = {
  active: boolean;
  /** 타이틀 줄의 검색 자리 */
  find?: HTMLElement | null;
  heart: (item: {id:string;title:string}) => ReactNode;
  /** 자료를 받기 전에 놓는 목록 */
  first?: ReactNode;
  /** 주소에 적힌 투자사, 유형과 지역 */
  asked: { firm?: string; kind?: string; region?: string };
  /** 펼친 투자사를 주소에 남긴다 */
  go: (firm?: Firm) => void;
};

export function InvestorBoard({active, find, heart, first, asked, go}: Props) {
  const {index,failed:programError,retry}=useFirmPrograms(active);
  const [data,setData] = useState<Data & Pick<Extras,"tools">>();
  const [failed,setFailed] = useState(false);
  const wanted=(a:Props["asked"]):Picks=>({...nothing,region:regions.find(r=>r===a.region)??"",whole:isBranch(a.kind)?a.kind:undefined});
  const [picks,pick] = useState(()=>wanted(asked)), [query,search] = useState("");
  // 주소가 밖에서 바뀌면 그 투자사를 펼치거나 그 갈래를 새로 놓는다. 이 화면에서 펼쳐 바뀐 주소는 그대로 둔다
  const [came,arrive]=useState({firm:asked.firm,turn:0}), [seen,see]=useState(asked), [own,setOwn]=useState(asked.firm);
  if(asked.firm!==seen.firm||asked.kind!==seen.kind||asked.region!==seen.region) {
    see(asked);
    if(asked.firm!==own||asked.kind&&(asked.kind!==seen.kind||asked.region!==seen.region)) {
      setOwn(asked.firm);
      arrive({firm:asked.firm,turn:came.turn+1});
      if(asked.firm||asked.kind) { pick(wanted(asked)); search(""); }
    }
  }
  function tell(firm?:Firm){ setOwn(firm&&String(firm.id)); go(firm); }
  useLoginView("plazaFirms",{query,picks}, saved=>{ search(saved.query); pick(saved.picks); },active && !!data);

  // 투자사 화면을 처음 열 때만 자료를 요청하고, 지원사업과 전환할 때는 검색 조건을 유지한다.
  useEffect(()=>{
    if (!active || data || failed) return;
    const controller = new AbortController();
    const get=<T,>(url:string)=>fetch(url,{signal:controller.signal}).then(r=>r.ok?r.json() as Promise<T>:null).catch(()=>null);
    const extras=get<Extras>("/support/investor-extras.json"), seats=get<Seats>("/support/programs?view=seats");
    fetch("/support/investors.json",{signal:controller.signal})
      .then(r=>{if(!r.ok) throw Error(); return r.json();})
      .then(async (result:Data)=>{
        if(!Array.isArray(result?.firms)||!result.meta?.built) throw Error();
        const [more,where]=await Promise.all([extras,seats]);
        if(!controller.signal.aborted) setData({...result,firms:withSeats(withIr(result.firms,more),where),tools:more?.tools??[]});
      })
      .catch(()=>{if(!controller.signal.aborted) setFailed(true);});
    return ()=>controller.abort();
  },[active,data,failed]);

  const services=useMemo(()=>data?serviceOffers(data.tools,data.firms):[],[data]);
  const rows=useMemo(()=>data?firmRows(data.firms,index??{},services,data.meta.built):[],[data,index,services]);
  const programs=useMemo(()=>programOffers(rows),[rows]);
  if (!active) return null;
  if (failed) return <div className={c.none} role="alert">
    투자사 정보를 불러오지 못했습니다. <button onClick={()=>setFailed(false)}>다시 시도</button>
  </div>;
  const waiting=!index&&!programError;
  if (!data&&!first) return <p className={c.none} style={{ marginBottom: "100svh" }} role="status">투자사 정보를 불러오는 중…</p>;

  const term=query.replace(/\s/g,"").toLowerCase();
  // 서버가 보낸 목록이 있으면 프로그램까지 받은 뒤 한 번에 바꾼다
  const ready=data&&!(first&&waiting)?rows:[];
  const start=came.firm?data?.firms.find(f=>String(f.id)===came.firm):undefined;
  const has=<T extends {words:string}>(list:T[])=>term?list.filter(x=>x.words.includes(term)):list;
  return <>
    {find&&createPortal(<ToolSearch label="투자사 검색" placeholder="투자사·분야·단계 검색" value={query}
      onChange={v=>{search(v);pick({...picks,region:""});}}/>,find)}
    <OfferBoard key={came.turn+(ready.length?"ready":"")} start={start} tell={tell} every={ready} firms={term?ready.filter(r=>r.text.includes(term)):ready} offers={{program:has(programs),service:has(services)}}
      searching={!!term} clear={()=>search("")} first={first} picks={picks} pick={pick} heart={heart}
      note={waiting?<p className={o.note} role="status">프로그램을 불러오는 중…</p>:programError&&<p className={o.note}>프로그램을 불러오지 못했습니다. <button type="button" onClick={retry}>다시 시도</button></p>||undefined}/>
  </>;
}
