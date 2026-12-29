import { Orb } from "@/components/ui/Orb";
import { Dawn } from "@/components/ui/toggles/Marks";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { MyProject } from "../mentoring/me/projects/route";
import { watchCollections } from "../onair/collections";
import { Icon } from "../onair/Icon";
import { QuoteCard } from "./QuoteCard";
import s from "./myProjects.module.css";

const date=new Intl.DateTimeFormat("ko-KR",{timeZone:"Asia/Seoul",year:"numeric",month:"numeric",day:"numeric"});
const steps=["접수","검토","팀 배정","진행","완료"];
const progress:Record<string,number>={"접수":0,"검토 중":1,"재배정 대기":1,"팀 배정":2,"진행 중":3,"완료":4};

function Person({person}:{person:MyProject["members"][number]}){
  if(!person) return <span className={s.person}>운영팀에 문의해 주세요</span>;
  return <Link className={s.person} href={"/mentoring/mentors/"+person.slug} prefetch={false}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {person.photo&&<img src={person.photo} alt="" width={28} height={28}/>}
    {person.name}<Orb small />
  </Link>;
}

function ProjectCard({project:p,first,reload}:{project:MyProject;first:boolean;reload:()=>void}){
  const waiting=p.quote?.status==="sent"&&!p.quote.expired;
  const [expanded,toggle]=useState(first||waiting);
  const [lead,...team]=p.members;
  const current=progress[p.phase];
  return <article className={s.card}>
    <button type="button" className={s.summary} aria-expanded={expanded} onClick={()=>toggle(!expanded)}>
      <span>
        <small>{date.format(new Date(p.submitted))} 접수 {p.mode&&" · "+p.mode}</small>
        <strong>{p.topics.join(" · ")||"사업개발 프로젝트"}</strong>
      </span>
      <b>{waiting?"견적 확인":p.phase}</b><Dawn size={24}/>
    </button>
    {expanded&&<div className={s.content}>
      {current!==undefined&&<ol className={s.steps} aria-label="프로젝트 진행상황">
        {steps.map((label,i)=><li key={label} aria-current={i===current?"step":undefined} data-filled={i<=current}>{label}</li>)}
      </ol>}
      {p.update&&<section className={s.notice}>
        <h3>운영팀 안내</h3><p>{p.update}</p>
      </section>}
      {p.quote&&<QuoteCard key={p.quote.no} id={p.id} quote={p.quote} reload={reload}/>}
      {p.members.length?<dl className={s.people}>
        <dt>담당 멘토</dt><dd><Person person={lead}/></dd>
        <dt>프로젝트팀</dt><dd>{team.length?team.map((person,i)=><Person key={i} person={person}/>):"담당 멘토 단독 진행"}</dd>
      </dl>:<p className={s.hint}>{p.phase==="문의 처리 완료"?"배정 없이 문의 처리가 끝났습니다.":p.phase==="재배정 대기"?"담당자를 다시 정하고 있습니다.":"담당 멘토와 팀이 정해지면 여기에 표시됩니다."}</p>}
      <div className={s.body}>
        <h3>의뢰 내용</h3>
        {p.stage&&<small>의뢰 당시 사업 단계 · {p.stage}</small>}
        <p>{p.message}</p>
        {p.link&&<a href={p.link} target="_blank" rel="noopener noreferrer">첨부한 참고 링크 열기 ↗</a>}
      </div>
      <small>의뢰 번호 #{p.id.slice(0,8)} {p.updated&&" · "+date.format(new Date(p.updated))+" 업데이트"}</small>
    </div>}
  </article>;
}

/** light: 밝은 화면(광장 MY)에서 */
export function MyProjects({light=false}:{light?:boolean}){
  const [projects,setProjects]=useState<MyProject[]>();
  const [error,setError]=useState("");
  const [attempt,retry]=useState(0);
  useEffect(()=>{
    let controller:AbortController|undefined;
    async function refresh(){
      if(document.hidden) return;
      controller?.abort();
      controller=new AbortController();
      const signal=controller.signal;
      try {
        const result=await fetch("/mentoring/me/projects",{cache:"no-store",signal});
        if(signal.aborted) return;
        if(result.status===401){
          setProjects(undefined);
          setError("로그인 후 다시 확인해 주세요.");
          return;
        }
        if(!result.ok) throw Error();
        const data=await result.json();
        if(!Array.isArray(data.projects)) throw Error();
        if(!signal.aborted){setProjects(data.projects);setError("");}
      }catch{
        if(!signal.aborted){setProjects(undefined);setError("의뢰를 불러오지 못했습니다.");}
      }
    }
    void refresh();
    const stop=watchCollections(refresh,true);
    return ()=>{controller?.abort();stop();};
  },[attempt]);
  const reload=()=>{setError("");retry(n=>n+1);};
  return <div className={s.list+(light?" "+s.light:"")}>
    {(!light||!!projects?.length)&&<div className={s.header}>
      <h3>프로젝트 의뢰 {projects&&projects.length+"건"}</h3>
      <button type="button" onClick={reload}>새로고침</button>
    </div>}
    {error?<p role="alert">{error}</p>:!projects?<p role="status">의뢰를 불러오는 중…</p>
      :projects.length?projects.map((p,i)=><ProjectCard key={p.id} project={p} first={i===0} reload={reload}/>)
      :<div className={s.empty}><Icon name="cube" size={32}/><p>이 계정으로 접수한 의뢰가 없습니다.</p>
        <Link href={light?"/mentoring/inquiry":"/universe/project"}>{light?"프로젝트 의뢰하기":"사업개발 프로젝트 설계하기"}<Orb small /></Link></div>}
  </div>;
}
