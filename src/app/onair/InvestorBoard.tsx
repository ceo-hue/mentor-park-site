import { Orb } from "@/components/ui/Orb";
import { Sunrise } from "@/components/ui/toggles/Marks";
import { useLoginView } from "@/components/member/LoginLink";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { initial, kinds, money, order, searchText, sinceOf, type Data, type Kind } from "../support/investors/finder";
import { FirmPrograms, useFirmPrograms } from "../support/investors/FirmPrograms";
import { opportunities, sectorsOf, stageOf, type Opportunity } from "../support/investors/profile";
import { BoardFilters, ToolSearch } from "./BoardFilters";
import { Icon } from "./Icon";
import s from "./plaza.module.css";
import c from "./sections.module.css";

type SwitchProps = {
  investors: boolean;
  programs: number;
  firms: number;
  change: (investors: boolean) => void;
};

/** 다른 우주로 건너가는 워프: 알약이 길게 늘어나고 빛줄기가 뒤따른다. */
function warp(box: HTMLElement, right: boolean) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  box.animate([{scale:"1"},{scale:"1.3 .74",offset:.45},{scale:"1"}],{duration:380,easing:"cubic-bezier(.5,0,.2,1)",pseudoElement:"::before"});
  const [from,to]=right?["-70%","170%"]:["170%","-70%"];
  box.animate([{backgroundPositionX:from,opacity:0},{opacity:1,offset:.35},{backgroundPositionX:to,opacity:0}],{duration:520,easing:"ease-out",pseudoElement:"::after"});
}

/** 지원사업·투자사 머리말: 다른 섹션처럼 왼쪽 홀로그램 영문, 오른쪽에 작은 알약형 전환. */
export function SupportSwitch({investors, programs, firms, change}: SwitchProps) {
  const box=useRef<HTMLDivElement>(null);
  const go=(next:boolean)=>{
    if(next===investors) return;
    warp(box.current!,next);
    change(next);
  };
  return <div className={c.filterHeading} data-parallax>
    <h2 className={c.holoTitle}>
      <span className={c.holoEn} aria-hidden="true" data-egg>{investors?"INVESTORS":"GRANTS"}</span>
      <span className={c.srOnly}>{investors?"투자사":"지원사업"}</span>
    </h2>
    <div ref={box} role="group" aria-label="지원사업과 투자사 전환" className={c.switcher} data-investors={investors}>
      <button type="button" aria-pressed={!investors} onClick={()=>go(false)}>
        지원사업 <span>{programs}</span>
      </button>
      <button type="button" aria-pressed={investors} onClick={()=>go(true)}>
        투자사 <span>{firms}</span>
      </button>
    </div>
  </div>;
}

type Props = {
  active: boolean;
  saved?: string[];
  heart: (item: {id:string;title:string}) => ReactNode;
};

function DnaBanner() {
  const points=Array.from({length:43},(_,i)=>{
    const angle=i*Math.PI/11;
    return {x:6+i*4, y:Math.round(Math.cos(angle)*28), near:Math.sin(angle)>0};
  });
  return <Link className={c.brain+" "+c.dna} href="/support/investors" prefetch={false}>
    <svg viewBox="0 0 180 130" aria-hidden="true">
      <g transform="rotate(-28 90 65)">
        {points.map(({x,y,near})=><g key={x}>
          <line x1={x} x2={x} y1={65+y} y2={65-y} stroke="#accbff" strokeWidth=".9" opacity=".65"/>
          <circle cx={x} cy={65+y} r={near?2.5:1.6} fill="#88ffe8"/>
          <circle cx={x} cy={65-y} r={near?1.6:2.5} fill="#d5b7ff"/>
        </g>)}
        {[1,-1].map(sign=><polyline key={sign} points={points.map(p=>p.x+","+(65+p.y*sign)).join(" ")}
          stroke={sign===1?"#93ffef":"#cea5ff"} strokeWidth="1.5" fill="none"/>)}
      </g>
    </svg>
    <span><strong>투자사 DNA</strong>투자 분야와 펀드 조건으로 우리 팀에 맞는 투자사를 찾아보세요.</span>
    <b className={c.go}>DNA 탐색하기<Orb /></b>
  </Link>;
}

const pageSize = 12;
export function InvestorBoard({active, saved, heart}: Props) {
  const {index,failed:programError,retry}=useFirmPrograms(active);
  const [programOnly,setProgramOnly]=useState(false);
  const [selected,setSelected]=useState<{name:string;items:Opportunity[]}>();
  const dialog=useRef<HTMLDialogElement>(null);
  const [data,setData] = useState<Data>();
  const [failed,setFailed] = useState(false);
  const [kind,select] = useState<Kind|"all">("all");
  const [query,search] = useState("");
  const [limit,setLimit] = useState(pageSize);
  useLoginView("plazaInvestors",{kind,query,limit,programOnly}, saved=>{
    select(saved.kind);
    search(saved.query);
    setLimit(saved.limit);
    setProgramOnly(saved.programOnly);
  },active && !!data);

  // 투자사 화면을 처음 열 때만 자료를 요청하고, 지원사업과 전환할 때는 검색 조건을 유지한다.
  useEffect(()=>{
    if (!active || data || failed) return;
    const controller = new AbortController();
    fetch("/support/investors.json",{signal:controller.signal})
      .then(r=>{if(!r.ok) throw Error(); return r.json();})
      .then((result:Data)=>{
        if(!Array.isArray(result?.firms)||!result.meta?.built) throw Error();
        if(!controller.signal.aborted) setData(result);
      })
      .catch(()=>{if(!controller.signal.aborted) setFailed(true);});
    return ()=>controller.abort();
  },[active,data,failed]);

  const rows=useMemo(()=>data?order(data.firms,initial,sinceOf(data.meta.built)).map(f=>{
    const items=opportunities(f,index??{});
    const stage=stageOf(f);
    const sectors=sectorsOf(f);
    const text=[searchText(f),stage.label,...items.map(i=>i.title)].join(" ").replace(/\s/g,"").toLowerCase();
    return {f,items,stage,sectors,text};
  }):[],[data,index]);
  if (!active) return null;
  if (failed) return <><div className={c.none} role="alert">
    투자사 정보를 불러오지 못했어요. <button onClick={()=>setFailed(false)}>다시 시도</button>
  </div><DnaBanner/></>;
  if (!data) return <p className={c.none} role="status">투자사 정보를 불러오는 중…</p>;

  const term=query.replace(/\s/g,"").toLowerCase();
  const matches=saved?rows.filter(({f})=>saved.includes("investor:"+f.id)):
    term?rows.filter(r=>r.text.includes(term)):rows;
  const base=programOnly?matches.filter(r=>r.items.length).sort((a,b)=>
    Number(b.items[0].status==="접수 중")-Number(a.items[0].status==="접수 중")
  ):matches;
  const options=[
    {id:"all" as const,label:"전체",count:base.length},
    ...kinds.map(({id,label})=>({id,label,count:base.filter(({f})=>f.kinds.includes(id)).length})),
  ];
  const results=kind==="all"?base:base.filter(({f})=>f.kinds.includes(kind));
  return <>
    {!saved&&<BoardFilters art="dna" label="투자사 유형" unit="곳" options={options} value={kind}
      onChange={id=>{select(id);setLimit(pageSize);}}
      search={<ToolSearch label="투자사 검색" placeholder="투자사·분야·단계 검색" value={query}
        onChange={v=>{search(v);setLimit(pageSize);}}/>}/>}
    {!saved&&<div className={c.programTools}>
      <button type="button" aria-pressed={programOnly} onClick={()=>{setProgramOnly(!programOnly);setLimit(pageSize);}}>
        <Sunrise/>프로그램 있는 곳만
        <span>{matches.filter(r=>r.items.length&&(kind==="all"||r.f.kinds.includes(kind))).length}곳</span>
      </button>
      {programOnly&&<span>지난 공고와 운영 사례 포함</span>}
      {programError?<button onClick={retry}>연계 공고 다시 불러오기</button>:!index?<span role="status">공고 확인 중…</span>:null}
    </div>}
    <div className={c.grids} aria-live="polite">
      {results.slice(0,limit).map(({f,stage,sectors,items})=>{
        const primary=term?items.find(p=>p.title.replace(/\s/g,"").toLowerCase().includes(term))??items[0]:items[0];
        return <article key={f.id} className={c.grant+" "+c.firm} data-type="investment">
          <div className={c.firmKinds}>
            {kinds.filter(k=>f.kinds.includes(k.id)).map(k=><span data-kind={k.id} key={k.id}>{k.label}</span>)}
          </div>
          <h3>{f.name}</h3>
          <dl className={c.facts}>
            <div><dt>투자 분야</dt><dd>
              {sectors.length?sectors.slice(0,3).map((field,i)=><span key={i}>{field}
                {i===2&&sectors.length>3&&<em> +{sectors.length-3}</em>}
              </span>):"분야 미확인"}
            </dd></div>
            <div><dt>투자 단계</dt><dd><b data-known={!!stage.source}>{stage.label}</b>
              {stage.source&&<small>· {stage.source}</small>}</dd></div>
          </dl>
          {primary&&<button type="button" className={c.program} aria-haspopup="dialog"
            onClick={()=>{setSelected({name:f.name,items:[primary,...items.filter(p=>p!==primary)]});dialog.current?.showModal();}}>
            <span>{primary.status==="마감"?"지난 공고":primary.status==="프로그램 소개"?"프로그램":primary.status}</span>
            <strong>{primary.title}</strong>
            {items.length>1&&<small>+{items.length-1}</small>}<Orb small />
          </button>}
          <Link href={"/support/investors?firm="+f.id} prefetch={false} className={c.firmDetail} aria-label={f.name+" 상세 보기"}>
            <span>{[f.region, f.vc?.live?"운용 펀드 "+f.vc.live+"개 · "+money(f.vc.liveSize):""].filter(Boolean).join("　")}</span>
            <span className={c.firmAction}>상세 보기<Orb small /></span>
          </Link>
          {heart({id:"investor:"+f.id,title:f.name})}
        </article>;
      })}
    </div>
    <dialog ref={dialog} aria-label="투자사 프로그램" className={c.programDialog} data-lenis-prevent=""
      onClick={e=>{if(e.target===e.currentTarget||(e.target as Element).closest("a")) e.currentTarget.close();}}>
      <div>
        <header>
          <h3><small>운영 프로그램</small>{selected?.name}</h3>
          <button onClick={()=>dialog.current?.close()} aria-label="닫기"><Icon name="close"/></button>
        </header>
        {selected&&<FirmPrograms items={selected.items}/>}
      </div>
    </dialog>
    {!results.length&&<div className={c.none}>{saved?"확인할 수 있는 투자사가 없습니다.":<>
      조건에 맞는 투자사가 없어요. <button onClick={()=>{search("");select("all");setProgramOnly(false);setLimit(pageSize);}}>전체 보기</button>
    </>}</div>}
    {results.length>limit&&<div className={s.load}>
      <button className={s.more} onClick={()=>setLimit(n=>n+pageSize)}>투자사 더 보기 <Icon name="down" size={16}/></button>
    </div>}
    {!saved&&<DnaBanner/>}
  </>;
}
