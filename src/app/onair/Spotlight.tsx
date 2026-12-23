import { Orb } from "@/components/ui/Orb";
import { useRef, useState } from "react";
import Link from "next/link";
import { Shape, Icon } from "./Art";
import Pass from "./Pass";
import type { Item } from "./directory";
import s from "./plaza.module.css";

type Slide = { title:string; badge:string; line:string; info:string; action:string; href:string; shape?:"mentor"|"pmf" };

export default function Spotlight({ event, count, mentors, hasIdeas }: { event?:Item; count:number; mentors:number; hasIdeas:boolean }) {
  const [index,setIndex]=useState(0);
  const start=useRef(0);
  const slides:Slide[]=[
    event ? {
      title:event.title.replace(" · ","\n"), badge:event.kind, line:event.body,
      info:event.event?.tickets?.open ? event.event.tickets.until.slice(5).replace("-",".")+" 멘토링 접수 마감" : event.date,
      action:event.event?.tickets?.open?"멘토링 요청하기":"프로그램 안내 보기",
      href:event.href+(event.event?.tickets?.open?"#request":""),
    } : {
      title:"창업 지원사업\n한눈에 보기", badge:"정부지원사업", line:"지역과 창업 단계에 맞는 지원사업을 찾아보세요.",
      info:count ? "상시·수시 포함 "+count+"건" : "지역별 · 분야별 공고 검색",
      action:"지원사업 찾기",href:count?"/onair?tab=support":"/support",
    },
    {
      title:"내게 맞는\n창업 멘토 찾기", badge:"멘토링", line:"사업계획서부터 투자 발표까지 멘토와 상의하세요.",
      info:mentors?"활동 멘토 "+mentors+"명":"분야별 멘토단", href:"/onair?tab=mentor#crew", action:"멘토 보기", shape:"mentor"
    },
    {title:"아이디어를\n상세페이지로", badge:"PMF 참여", line:"겪어 본 사람들의 경험으로 아이디어의 방향을 잡으세요.",
      info:"경험 응답 · 공명 점수",href:hasIdeas?"/onair?tab=pmf":"/pmf/new",action:hasIdeas?"아이디어 보기":"아이디어 올리기",shape:"pmf"},
  ];
  const current=slides[index];
  const change=(by:number)=>setIndex(i=>(i+by+slides.length)%slides.length);
  return <section aria-label="추천 프로그램" data-dark={!!current.shape} data-parallax className={s.hero}
    onTouchStart={e=>{start.current=e.touches[0].clientX;}}
    onTouchEnd={e=>{const dx=e.changedTouches[0].clientX-start.current; if(Math.abs(dx)>55) change(dx>0?-1:1);}}>
    <div className={s.slide} key={index}>
      {current.shape?<Shape id={current.shape}/>:<Pass/>}
      <div className={s.copy} aria-live="polite">
        <p className={s.eyebrow}><span/>{current.badge}</p>
        <h1>{current.title}</h1>
        <p className={s.line}>{current.line}</p>
        <p className={s.when}>{current.info}</p>
        <Link className={s.cta} data-magnetic href={current.href}>{current.action}<Orb/></Link>
      </div>
    </div>
    <div className={s.controls}>
      <button onClick={()=>change(-1)} aria-label="이전 추천"><Icon name="prev" size={17}/></button>
      <span>0{index+1} <em>/ 03</em></span>
      <button onClick={()=>change(1)} aria-label="다음 추천"><Icon name="next" size={17}/></button>
    </div>
  </section>;
}
