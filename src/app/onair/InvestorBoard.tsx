import { useLoginView } from "@/components/member/LoginLink";
import { createPortal } from "react-dom";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { kindLabel, regions, type Data, type Extras, type Firm, type Kind } from "../support/investors/finder";
import { useFirmPrograms } from "../support/investors/FirmPrograms";
import { programOffers, serviceOffers, withIr, withSeats } from "../support/investors/offers";
import { firmRows } from "./firm-rows";
import { ToolSearch } from "./BoardFilters";
import { MenuHead, Switcher } from "./MenuHead";
import type { Seats } from "../support/investors/seats";
import { OfferBoard, type FirmView } from "./Offers";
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
  const [kind,select] = useState<Kind|"all">(asked.kind&&Object.hasOwn(kindLabel,asked.kind)?asked.kind as Kind:"all");
  const [query,search] = useState("");
  const [view,setView] = useState<FirmView>(asked.firm||asked.kind?"firms":"program");
  const [region,pick] = useState<string>(regions.find(r=>r===asked.region)??"");
  // 주소가 밖에서 바뀌면 그 투자사를 펼쳐 새로 놓는다. 이 화면에서 펼쳐 바뀐 주소는 그대로 둔다
  const [came,arrive]=useState({firm:asked.firm,turn:0}), [seen,see]=useState(asked.firm), [own,setOwn]=useState(asked.firm);
  if(asked.firm!==seen) {
    see(asked.firm);
    if(asked.firm!==own) {
      setOwn(asked.firm);
      arrive({firm:asked.firm,turn:came.turn+1});
      if(asked.firm) { setView("firms"); select("all"); search(""); pick(""); }
    }
  }
  function tell(firm?:Firm){ setOwn(firm&&String(firm.id)); go(firm); }
  useLoginView("plazaInvestors",{kind,query,view,region}, saved=>{
    select(saved.kind);
    search(saved.query);
    if(saved.view) setView(saved.view);
    if(saved.region) pick(saved.region);
  },active && !!data);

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
  if (first&&(!data||waiting)) return first;
  if (!data) return <p className={c.none} style={{ marginBottom: "100svh" }} role="status">투자사 정보를 불러오는 중…</p>;

  const term=query.replace(/\s/g,"").toLowerCase();
  const matches=term?rows.filter(r=>r.text.includes(term)):rows;
  const offers={program:term?programs.filter(x=>x.words.includes(term)):programs,service:term?services.filter(x=>x.words.includes(term)):services};
  const start=came.firm?data.firms.find(f=>String(f.id)===came.firm):undefined;
  return <>
    {find&&createPortal(<ToolSearch label="투자사 검색" placeholder="투자사·분야·단계 검색" value={query}
      onChange={v=>{search(v);pick("");}}/>,find)}
    <OfferBoard key={came.turn} start={start} tell={tell} offers={offers} firms={matches} every={rows} wide={!!term} clear={()=>search("")} waiting={waiting} retry={programError?retry:undefined}
      view={view} setView={setView} region={region} choose={pick} kind={kind} select={select} heart={heart}/>
  </>;
}
