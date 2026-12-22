"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ScrollUnlock } from "@/app/mentoring/ScrollUnlock";
import { useAccountMenu } from "@/app/support/Account";
import glass from "@/app/support/glass.module.css";
import { SiteNav } from "@/app/support/SiteNav";
import { SubBrand } from "@/app/support/SubBrand";
import { modes, packages } from "@/app/universe/project-design/packages";
import { projectScene } from "@/app/universe/project-design/scene";
import { useMember } from "@/components/member/useMember";
import { brand } from "@/content/site";
import type { Expert } from "@/lib/mentoring/project-match";
import type { RequesterContact } from "@/lib/mentoring/requester-contact";
import { ProjectInquiryForm, type Plan } from "./ProjectInquiryForm";
import s from "./inquiry.module.css";

const places=[[25,12],[75,12],[92,50],[75,88],[25,88],[8,50]];

/** 넓은 화면: 3D 설계 화면의 큐브가 이어진다. 의뢰서에서 고른 분야가 그 자리에서 빛난다 */
function Cube({ plan, paused }: { plan:Plan; paused:boolean }) {
  const canvas=useRef<HTMLCanvasElement>(null);
  const stage=useRef<HTMLDivElement>(null);
  const scene=useRef<ReturnType<typeof projectScene>|null>(null);
  useEffect(()=>{
    if(!canvas.current!.getContext("2d")) return;
    const view=projectScene(canvas.current!,stage.current!);
    scene.current=view;
    return ()=>{scene.current=null;view.dispose();};
  },[]);
  useEffect(()=>{
    const mode=modes.findIndex(m=>m.name===plan.mode);
    scene.current?.update(packages.flatMap((p,i)=>plan.topics.includes(p.topic)?[i]:[]),mode<0?1:mode,false);
  },[plan]);
  useEffect(()=>{scene.current?.covered(paused);},[paused]);
  return <div ref={stage} className={s.cube} aria-hidden="true">
    <canvas ref={canvas}/>
    {packages.map((p,i)=><i key={p.name} data-module={i} style={{left:places[i][0]+"%",top:places[i][1]+"%"}}/>)}
  </div>;
}

const wide="(min-width: 900px)";

type Props={ submissionId:string; experts:Expert[]; contact:RequesterContact|null; /** 사업자 정보와 약관 */ children:ReactNode };

export function InquirySpace({ submissionId, experts, contact, children }: Props) {
  const member=useMember();
  const {myDialog,dialogs,paused}=useAccountMenu(member);
  const [plan,setPlan]=useState<Plan>({mode:"",topics:[]});
  const [roomy,setRoomy]=useState(false);
  useEffect(()=>{
    const query=matchMedia(wide);
    const check=()=>setRoomy(query.matches);
    check();
    query.addEventListener("change",check);
    return ()=>query.removeEventListener("change",check);
  },[]);
  return <main className={`${s.page} ${glass.frame} ${glass.sky}`}>
    <ScrollUnlock/>
    <header className={s.header}>
      <SubBrand name="온에어플래닛" current="project"/>
      <SiteNav member={member} myDialog={myDialog}/>
    </header>
    {dialogs}
    <div className={s.layout}>
      <div className={s.lead}>
        <p className={s.eyebrow}>BUSINESS DEVELOPMENT</p>
        <h1>프로젝트 <span>의뢰</span></h1>
        <p className={s.subtitle}>온에어플래닛 운영팀이 의뢰 내용을 확인하고 담당 멘토와 팀을 조율합니다.</p>
        <Link className={s.back} href="/universe/project"><span aria-hidden="true">←</span> 필요한 일을 3D로 설계하고 채우기</Link>
        {roomy&&<Cube plan={plan} paused={paused}/>}
      </div>
      <div className={s.main}>
      <section className={`${s.sheet} ${glass.pane} ${glass.read}`} aria-label="프로젝트 의뢰서">
        <ProjectInquiryForm submissionId={submissionId} experts={experts} contact={contact} onPlan={setPlan}/>
      </section>
      <footer className={s.footer}>
      <p className={s.urgent}>급한 문의는 <a href={`tel:${brand.phone.replace(/\./g,"")}`}>{brand.phone}</a> 또는 <a href={`mailto:${brand.email}`}>{brand.email}</a>로 연락해 주세요.</p>
      {children}
      </footer>
      </div>
    </div>
  </main>;
}
