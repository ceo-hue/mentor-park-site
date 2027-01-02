import { useLoginView } from "@/components/member/LoginLink";
import { createPortal } from "react-dom";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { kindLabel, regions, type Data, type Extras, type Firm, type Kind } from "../support/investors/finder";
import { useFirmPrograms } from "../support/investors/FirmPrograms";
import { programOffers, serviceOffers, withIr, withSeats } from "../support/investors/offers";
import { firmRows } from "./firm-rows";
import { HoloTitle } from "./HoloTitle";
import { ToolSearch } from "./BoardFilters";
import { InvestorMap } from "./InvestorMap";
import type { Seats } from "../support/investors/seats";
import { OfferBoard, type FirmView } from "./Offers";
import type { Stage } from "./MapStage";
import c from "./sections.module.css";

export const boards = [["home", "지원사업"], ["investors", "투자사"], ["spaces", "창업 공간"]] as const;
export type Board = (typeof boards)[number][0];
type SwitchProps = {
  board: Board;
  change: (board: Board) => void;
  /** 지금 목록의 검색창이 들어올 자리 */
  find: (slot: HTMLElement | null) => void;
};

/** 다른 우주로 건너가는 워프: 알약이 길게 늘어나고 빛줄기가 뒤따른다. */
function warp(box: HTMLElement, right: boolean) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  box.animate([{scale:"1"},{scale:"1.3 .74",offset:.45},{scale:"1"}],{duration:380,easing:"cubic-bezier(.5,0,.2,1)",pseudoElement:"::before"});
  const [from,to]=right?["-70%","170%"]:["170%","-70%"];
  box.animate([{backgroundPositionX:from,opacity:0},{opacity:1,offset:.35},{backgroundPositionX:to,opacity:0}],{duration:520,easing:"ease-out",pseudoElement:"::after"});
}

/** 지원사업, 투자사, 창업 공간을 오가는 작은 알약 */
export function Switcher({board, change}: Omit<SwitchProps,"find">) {
  const box=useRef<HTMLDivElement>(null);
  const at=(id:Board)=>boards.findIndex(b=>b[0]===id);
  const go=(next:Board)=>{
    if(next===board) return;
    warp(box.current!,at(next)>at(board));
    change(next);
  };
  return <div ref={box} role="group" aria-label="지원사업, 투자사, 창업 공간 전환" className={c.switcher} data-board={board}>
      {boards.map(([id,name])=><button key={id} type="button" aria-pressed={board===id} onClick={()=>go(id)}>
        {name}
      </button>)}
    </div>;
}

const heads:Record<Board,{en:string;sky:"way"|"nebula"}>={home:{en:"GRANTS",sky:"way"},investors:{en:"INVESTORS",sky:"nebula"},spaces:{en:"SPACES",sky:"way"}};
/** 머리말: 왼쪽 홀로그램 영문, 가운데 검색창, 오른쪽 끝에 전환. */
export function SupportSwitch({find, ...rest}: SwitchProps) {
  const {en,sky}=heads[rest.board];
  return <HoloTitle en={en} ko={boards.find(b=>b[0]===rest.board)![1]} sky={sky}>
    <div className={c.titleFind} ref={find}/>
    <Switcher {...rest}/>
  </HoloTitle>;
}

type Props = {
  active: boolean;
  /** 타이틀 줄의 검색 자리 */
  find?: HTMLElement | null;
  heart: (item: {id:string;title:string}) => ReactNode;
  /** 휴대폰일 때만: 지도를 바탕에 둔 화면 */
  stage?: Stage;
  /** 자료를 받기 전에 놓는 목록 */
  first?: ReactNode;
  /** 주소에 적힌 투자사, 유형과 지역 */
  asked: { firm?: string; kind?: string; region?: string };
  /** 펼친 투자사를 주소에 남긴다 */
  go: (firm?: Firm) => void;
};

export function InvestorBoard({active, find, heart, stage, first, asked, go}: Props) {
  const {index,failed:programError,retry}=useFirmPrograms(active);
  const [data,setData] = useState<Data & Pick<Extras,"tools">>();
  const [failed,setFailed] = useState(false);
  const [kind,select] = useState<Kind|"all">(asked.kind&&Object.hasOwn(kindLabel,asked.kind)?asked.kind as Kind:"all");
  const [query,search] = useState("");
  const [view,setView] = useState<FirmView>(asked.firm||asked.kind?"firms":"program");
  const [picked,pick] = useState({region:regions.find(r=>r===asked.region)??"",district:""});
  // 주소가 밖에서 바뀌면 그 투자사를 펼쳐 새로 놓는다. 이 화면에서 펼쳐 바뀐 주소는 그대로 둔다
  const [came,arrive]=useState({firm:asked.firm,turn:0}), [seen,see]=useState(asked.firm), [own,setOwn]=useState(asked.firm);
  if(asked.firm!==seen) {
    see(asked.firm);
    if(asked.firm!==own) {
      setOwn(asked.firm);
      arrive({firm:asked.firm,turn:came.turn+1});
      if(asked.firm) { setView("firms"); select("all"); search(""); pick({region:"",district:""}); }
    }
  }
  function tell(firm?:Firm){ setOwn(firm&&String(firm.id)); go(firm); }
  useLoginView("plazaInvestors",{kind,query,view,picked}, saved=>{
    select(saved.kind);
    search(saved.query);
    if(saved.view) setView(saved.view);
    if(saved.picked) pick(saved.picked);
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
  if (first&&!stage&&(!data||waiting)) return first;
  if (!data) return <p className={c.none} style={{ marginBottom: "100svh" }} role="status">투자사 정보를 불러오는 중…</p>;

  const term=query.replace(/\s/g,"").toLowerCase();
  const matches=term?rows.filter(r=>r.text.includes(term)):rows;
  const offers={program:term?programs.filter(x=>x.words.includes(term)):programs,service:term?services.filter(x=>x.words.includes(term)):services};
  const start=came.firm?data.firms.find(f=>String(f.id)===came.firm):undefined;
  if (stage) return <InvestorMap key={came.turn} start={start} tell={tell} begin={{view,region:picked.region}} {...{kind,select,query,search,heart,stage,offers,waiting}} rows={matches} every={rows}/>;
  return <>
    {find&&createPortal(<ToolSearch label="투자사 검색" placeholder="투자사·분야·단계 검색" value={query}
      onChange={v=>{search(v);pick({region:"",district:""});}}/>,find)}
    <OfferBoard key={came.turn} start={start} tell={tell} offers={offers} firms={matches} every={rows} wide={!!term} waiting={waiting} retry={programError?retry:undefined}
      view={view} setView={setView} picked={picked} choose={pick} kind={kind} select={select} heart={heart}/>
  </>;
}
