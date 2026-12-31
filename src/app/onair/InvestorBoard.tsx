import { useViewed, Views } from "@/components/Views";
import { useLoginView } from "@/components/member/LoginLink";
import { Orb } from "@/components/ui/Orb";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { initial, kinds, money, order, searchText, sinceOf, type Data, type Extras, type Firm, type Kind } from "../support/investors/finder";
import { useFirmPrograms } from "../support/investors/FirmPrograms";
import { contactOf, isIn, offerWeight, programOffers, serviceOffers, withIr, withSeats } from "../support/investors/offers";
import { opportunities, sectorsOf, stageOf } from "../support/investors/profile";
import { HoloTitle } from "./HoloTitle";
import { BoardFilters, ToolSearch } from "./BoardFilters";
import { Icon } from "./Icon";
import { InvestorMap } from "./InvestorMap";
import type { Seats } from "../support/investors/seats";
import { FirmOffers, OfferBoard, type OfferView } from "./Offers";
import type { Stage } from "./MapStage";
import s from "./plaza.module.css";
import c from "./sections.module.css";
import o from "./offers.module.css";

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
  saved?: string[];
  heart: (item: {id:string;title:string}) => ReactNode;
  /** 휴대폰일 때만: 지도를 바탕에 둔 화면 */
  stage?: Stage;
  /** 다른 메뉴의 결과와, 그것을 찾을 검색어 알리기 */
  others?: ReactNode;
  ask?: (text: string) => void;
};

const pageSize = 12;
export function InvestorBoard({active, find, saved, heart, stage, others, ask}: Props) {
  const {index,failed:programError,retry}=useFirmPrograms(active);
  const [selected,setSelected]=useState<Firm>();
  const dialog=useRef<HTMLDialogElement>(null);
  const [data,setData] = useState<Data & Pick<Extras,"tools">>();
  const [failed,setFailed] = useState(false);
  const [kind,select] = useState<Kind|"all">("all");
  const [query,search] = useState("");
  const [limit,setLimit] = useState(pageSize);
  const [view,setView] = useState<OfferView>("program");
  const [picked,pick] = useState({region:"",district:""});
  useLoginView("plazaInvestors",{kind,query,limit,view,picked}, saved=>{
    select(saved.kind);
    search(saved.query);
    setLimit(saved.limit);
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
  const rows=useMemo(()=>data?order(data.firms,initial,sinceOf(data.meta.built)).map(f=>{
    const items=opportunities(f,index??{});
    const own=services.filter(x=>x.firm===f);
    const stage=stageOf(f);
    const sectors=sectorsOf(f);
    const text=[searchText(f),stage.label,...items.map(i=>i.title),...own.map(x=>x.title)].join(" ").replace(/\s/g,"").toLowerCase();
    return {f,items,services:own,stage,sectors,text,weight:offerWeight(f,items,own)};
  }).sort((a,b)=>b.weight-a.weight):[],[data,index,services]);
  const programs=useMemo(()=>programOffers(rows),[rows]);
  useEffect(()=>{ if(active) ask?.(query); },[active,ask,query]);
  if (!active) return null;
  if (failed) return <div className={c.none} role="alert">
    투자사 정보를 불러오지 못했습니다. <button onClick={()=>setFailed(false)}>다시 시도</button>
  </div>;
  if (!data) return <p className={c.none} style={{ marginBottom: "100svh" }} role="status">투자사 정보를 불러오는 중…</p>;

  const term=query.replace(/\s/g,"").toLowerCase();
  const matches=saved?rows.filter(({f})=>saved.includes("investor:"+f.id)):
    term?rows.filter(r=>r.text.includes(term)):rows;
  const offers={program:term?programs.filter(x=>x.words.includes(term)):programs,service:term?services.filter(x=>x.words.includes(term)):services};
  const waiting=!index&&!programError;
  if (stage) return <InvestorMap {...{kind,select,query,search,heart,stage,others,offers,waiting}} rows={matches} every={rows}/>;
  // 지도에서 고른 지역은 투자사 목록에도. 투자사는 시·도까지만 안다
  const base=saved?matches:matches.filter(({f})=>isIn(f,{region:picked.region,district:""}));
  const show=(f:Firm)=>{setSelected(f);dialog.current?.showModal();};
  const chosen=rows.find(r=>r.f.id===selected?.id);
  const options=[
    {id:"all" as const,label:"전체",count:base.length},
    ...kinds.map(({id,label})=>({id,label,count:base.filter(({f})=>f.kinds.includes(id)).length})),
  ];
  const results=kind==="all"?base:base.filter(({f})=>f.kinds.includes(kind));
  return <>
    {find&&createPortal(<ToolSearch label="투자사 검색" placeholder="투자사·분야·단계 검색" value={query}
      onChange={v=>{search(v);pick({region:"",district:""});setLimit(pageSize);}}/>,find)}
    {!saved&&(waiting||!!offers.program.length||!!offers.service.length)&&<OfferBoard key={term} offers={offers} waiting={waiting} retry={programError?retry:undefined}
      view={view} setView={setView} picked={picked} choose={next=>{pick(next);setLimit(pageSize);}} show={show}/>}
    {!saved&&<BoardFilters art="dna" label="투자사 유형" unit="곳" options={options} value={kind}
      onChange={id=>{select(id);setLimit(pageSize);}} left={<h3 className={o.title}>{picked.region} 투자사 <b>{results.length}곳</b></h3>}/>}
    <div className={c.grids} aria-live="polite">
      {results.slice(0,limit).map(({f,stage,sectors,items,services:own})=>{
        const primary=term?items.find(p=>p.title.replace(/\s/g,"").toLowerCase().includes(term))??items[0]:items[0];
        return <article key={f.id} className={c.grant+" "+c.firm} data-type="investment">
          <div className={c.nebula}>
            <div className={c.firmKinds}>
              {kinds.filter(k=>f.kinds.includes(k.id)).map(k=><span data-kind={k.id} key={k.id}>{k.label}</span>)}
            </div>
            <h3>{f.name}</h3>
          </div>
          <dl className={c.facts}>
            <div><dt>투자 분야</dt><dd>
              {sectors.length?sectors.slice(0,3).map((field,i)=><span key={i}>{field}
                {i===2&&sectors.length>3&&<em> +{sectors.length-3}</em>}
              </span>):"분야 미확인"}
            </dd></div>
            <div><dt>투자 단계</dt><dd><b data-known={!!stage.source}>{stage.label}</b>
              {stage.source&&<small>· {stage.source}</small>}</dd></div>
          </dl>
          {(primary||!!own.length||contactOf(f))&&<button type="button" className={o.offers} aria-haspopup="dialog" onClick={()=>show(f)}>
            {primary&&<span><span>{primary.status==="마감"?"지난 공고":"프로그램"}</span><strong>{primary.title}</strong>{items.length>1&&<small>+{items.length-1}</small>}</span>}
            {!!own.length&&<span><span>서비스</span><strong>{own[0].title}</strong>{own.length>1&&<small>+{own.length-1}</small>}</span>}
            {contactOf(f)&&<span><span>투자 문의</span><strong>공식 창구</strong></span>}
          </button>}
          <Link href={"/support/investors?firm="+f.id} prefetch={false} className={c.firmDetail} aria-label={f.name+" 상세 보기"}>
            <span>{[f.region, f.vc?.live?"운용 펀드 "+f.vc.live+"개 · "+money(f.vc.liveSize):""].filter(Boolean).join("　")}</span>
            <Views item={"investor:"+f.id}/>
            <span className={c.firmAction}>상세 보기</span>
          </Link>
          {heart({id:"investor:"+f.id,title:f.name})}
        </article>;
      })}
    </div>
    <dialog ref={dialog} aria-label={selected?selected.name+" 프로그램과 서비스":undefined} className={c.programDialog} data-lenis-prevent=""
      onClose={()=>setSelected(undefined)}
      onClick={e=>{if(e.target===e.currentTarget||(e.target as Element).closest("a")) e.currentTarget.close();}}>
      {chosen&&<FirmSheet key={chosen.f.id} firm={chosen.f} close={()=>dialog.current?.close()}>
        <FirmOffers firm={chosen.f} items={chosen.items} services={chosen.services}/>
      </FirmSheet>}
    </dialog>
    {!results.length&&<div className={c.none}>{saved?"확인할 수 있는 투자사가 없습니다.":<>
      조건에 맞는 투자사가 없습니다. <button onClick={()=>{search("");select("all");pick({region:"",district:""});setLimit(pageSize);}}>전체 보기</button>
    </>}</div>}
    {results.length>limit&&<div className={s.load}>
      <button className={s.more} onClick={()=>setLimit(n=>n+pageSize)}>투자사 더 보기 <Icon name="down" size={16}/></button>
    </div>}
    {others}
  </>;
}

function FirmSheet({firm,close,children}:{firm:Firm;close:()=>void;children:ReactNode}) {
  useViewed("investor:"+firm.id);
  return <div>
    <header>
      <h3><small>{kinds.filter(k=>firm.kinds.includes(k.id)).map(k=>k.label).join(" · ")}</small>{firm.name}</h3>
      <button onClick={close} aria-label="닫기"><Icon name="close"/></button>
    </header>
    {children}
    <Link href={"/support/investors?firm="+firm.id} prefetch={false} className={o.all}>투자사 상세 보기<Orb small/></Link>
  </div>;
}
