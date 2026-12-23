"use client";

import { Orb } from "@/components/ui/Orb";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { SiteNav } from "@/app/support/SiteNav";
import { useAccountMenu } from "@/app/support/Account";
import { drafts } from "@/app/support/journey";
import { ScrollUnlock } from "@/app/mentoring/ScrollUnlock";
import { SubBrand } from "@/app/support/SubBrand";
import { Satellite } from "@/components/ui/toggles/Satellite";
import glass from "@/app/support/glass.module.css";
import { useMember } from "@/components/member/useMember";
import { projectScene } from "./scene";
import { applyPlan, inquiry, modes, packages } from "./packages";
import s from "./project.module.css";

function Glyph({path,size=20}:{path:string;size?:number}) {
  return <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path}/></svg>;
}
const subscribe = () => () => {};
const resume = () => drafts.get(inquiry);
const empty = () => undefined;
const arrow="M4 12h16m-7-7 7 7-7 7";

export default function Project() {
  const member=useMember();
  const {myDialog,dialogs,paused}=useAccountMenu(member);
  const previous=useSyncExternalStore(subscribe,resume,empty);
  const [choice,setLevel]=useState<number>();
  const [fields,setSelected]=useState<number[]>();
  const restored=useMemo(()=>packages.flatMap((p,i)=>previous?.get("topics")?.includes(p.topic)?[i]:[]),[previous]);
  const savedMode=modes.findIndex(m=>m.name===previous?.get("mode")?.[0]);
  const level=choice??(savedMode<0?1:savedMode);
  const selected=fields??restored;
  const [review,setReview]=useState(false);
  const [browse,setBrowse]=useState(false);
  const [hover,setHover]=useState(-1);
  const scene=useRef<ReturnType<typeof projectScene>|null>(null);
  const canvas=useRef<HTMLCanvasElement>(null);
  const stage=useRef<HTMLDivElement>(null);
  const drag=useRef<{x:number;y:number}|null>(null);
  const panel=useRef<HTMLDivElement>(null);
  const next=useRef<HTMLButtonElement>(null);
  const current=hover>=0?hover:selected.at(-1);
  useEffect(()=>{
    const el=canvas.current!;
    if (!el.getContext("2d")) return;
    const view=projectScene(el,stage.current!);
    scene.current=view;
    return ()=>{scene.current=null;view.dispose();};
  },[]);
  useEffect(()=>{scene.current?.update(selected,level,review);},[selected,level,review]);
  useEffect(()=>{scene.current?.covered(paused);},[paused]);
  useEffect(()=>{scene.current?.hover(hover);},[hover]);
  function toggle(i:number) {
    setSelected(selected.includes(i)?selected.filter(n=>n!==i):[...selected,i]);
  }
  function inspect(value:boolean) {
    setReview(value);
    setBrowse(value&&!selected.length);
    setHover(-1);
    requestAnimationFrame(()=>{
      const target=value?panel.current:next.current;
      target?.focus({preventScroll:true});
      target?.scrollIntoView({block:"nearest",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
    });
  }
  function prepare() {
    const draft=drafts.get(inquiry)??new Map<string,string[]>();
    applyPlan(draft,level,selected);
    drafts.set(inquiry,draft);
  }
  const placements=[[25,15],[74,15],[88,50],[74,85],[25,85],[12,50]];
  return <main className={`${s.page} ${glass.frame}`} data-mode={level} data-review={review} onKeyDown={e=>{if(review&&e.key==="Escape"&&!paused)inspect(false);}}>
    <ScrollUnlock/>
    <header className={s.header}>
      <SubBrand current="project"/>
      <SiteNav member={member} myDialog={myDialog}/>
    </header>
    {dialogs}
    <div className={s.layout}>
      <div className={s.lead}>
        <p className={s.eyebrow}><i/> BUSINESS DEVELOPMENT</p>
        <h1>사업개발 <span>프로젝트</span></h1>
        <p className={s.subtitle}>협업 방식과 필요한 분야를 선택해 주세요.</p>
      </div>
      <div className={s.scene} ref={stage} role="group" aria-label="사업개발 분야 선택, 복수 선택 가능">
        <canvas ref={canvas} aria-hidden="true"
          onPointerDown={e=>{
            if(e.button!==0)return;
            drag.current={x:e.clientX,y:e.clientY};
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={e=>{
            const prev=drag.current;
            if(prev){
              scene.current?.rotate(e.clientX-prev.x,e.clientY-prev.y);
              drag.current={x:e.clientX,y:e.clientY};
            }else if(e.pointerType==="mouse"){
              const box=e.currentTarget.getBoundingClientRect();
              scene.current?.pointer((e.clientX-box.left)/box.width-.5,(e.clientY-box.top)/box.height-.5);
            }
          }}
          onPointerLeave={()=>scene.current?.pointer(0,0)}
          onLostPointerCapture={()=>{drag.current=null;}}/>
        {packages.map((p,i)=>{
          const on=selected.includes(i);
          return <button key={p.name} type="button" data-module={i} className={s.node}
            style={{"--tone":p.color,"--x":placements[i][0]+"%","--y":placements[i][1]+"%"} as CSSProperties}
            aria-pressed={on}
            onPointerEnter={e=>{if(e.pointerType==="mouse")setHover(i);}}
            onPointerLeave={()=>setHover(-1)}
            onFocus={e=>{if(e.currentTarget.matches(":focus-visible"))setHover(i);}}
            onBlur={()=>setHover(-1)}
            onClick={()=>toggle(i)}>
              <Glyph path={p.icon}/><b>{p.name}</b>
              <span><Glyph path={on?"M5 12l5 5L20 7":"M5 12h14M12 5v14"} size={15}/></span>
          </button>;
        })}
      </div>
      <section className={s.configure} aria-label="협업 방식 및 설계안">
        <div className={s.modes} role="group" aria-label="협업 방식">
          {modes.map((m,i)=><button key={m.name} type="button" aria-pressed={level===i} onClick={()=>setLevel(i)}>{m.name}</button>)}
          <Satellite at={String(level)} track tone="#fff"/>
        </div>
        {!review?<div className={s.copy}>
          <p key={level+"-"+current} aria-live="polite">{current!==undefined?<><strong style={{color:packages[current].color}}>{packages[current].name}</strong> {packages[current].tasks[level]}</>:modes[level].text}</p>
          <button ref={next} className={s.action} onClick={()=>inspect(true)}>
            {selected.length?"설계안 확인하기":"패키지 살펴보기"}
            {!!selected.length&&<b>{selected.length}</b>}<Orb/>
          </button>
        </div>:<div className={s.review} ref={panel} tabIndex={-1}>
          <div className={s.reviewHead}>
            <h2>{browse||!selected.length?"분야별 업무":"선택한 분야 "+selected.length+"개"}</h2>
            <button onClick={()=>inspect(false)}><Glyph size={16} path="M20 12H4m7-7-7 7 7 7"/> 돌아가기</button>
          </div>
          <p aria-live="polite">{modes[level].text}</p>
          <div className={s.tasks} data-fx="wave" key={String(browse)}>
            {packages.map((p,i)=>(browse||!selected.length||selected.includes(i))&&<button key={p.name} type="button" aria-pressed={selected.includes(i)}
              style={{"--tone":p.color} as CSSProperties} onClick={()=>toggle(i)}>
              <strong>{p.name}<Glyph path={selected.includes(i)?"M5 12l5 5L20 7":"M5 12h14M12 5v14"} size={17}/></strong>
              <span>{p.tasks[level]}</span>
            </button>)}
          </div>
          {!!selected.length&&<button className={s.more} onClick={()=>setBrowse(!browse)}>
            {browse?"선택한 분야만 보기 ("+selected.length+")":"다른 분야 추가하기"}<Glyph size={16} path={browse?arrow:"M5 12h14M12 5v14"}/>
          </button>}
          {selected.length?<Link className={s.action} href={inquiry} prefetch={false} onNavigate={prepare}>
            의뢰서 작성·전문가 추천<Orb/></Link>:<p>함께할 분야를 하나 이상 선택해 주세요.</p>}
        </div>}
      </section>
    </div>
    <footer className={s.bottom}>
      <Link href="/#m-contact"><Glyph path="M20 12H4m7-7-7 7 7 7" size={17}/>우주 여정으로</Link>
      <div className={s.controls} role="group" aria-label="큐브 시점 조절">
        <span>드래그해서 회전</span>
        <button aria-label="축소" onClick={()=>scene.current?.zoom(-.1)}><Glyph path="M5 12h14" size={17}/></button>
        <button aria-label="확대" onClick={()=>scene.current?.zoom(.1)}><Glyph path="M5 12h14M12 5v14" size={17}/></button>
        <button aria-label="시점 초기화" onClick={()=>scene.current?.reset()}><Glyph path="M3 11a9 9 0 1 1 2 7M3 4v7h7" size={17}/></button>
      </div>
    </footer>
  </main>;
}
