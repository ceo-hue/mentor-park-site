import { Orb } from "@/components/ui/Orb";
import { useRef, useState } from "react";
import Link from "next/link";
import { Shape, Icon } from "./Art";
import Pass from "./Pass";
import { BOARD } from "@/lib/talk/talk";
import type { Item } from "./directory";
import s from "./plaza.module.css";

type Slide = { title:string; badge:string; line:string; info:string; action:string; href:string; shape?:"mentor"|"pmf" };

export default function Spotlight({ event, count, mentors }: { event?:Item; count:number; mentors:number }) {
  const [index,setIndex]=useState(0);
  const start=useRef(0);
  const slides:Slide[]=[
    event ? {
      title:event.title.replace(" · ","\n"), badge:event.kind, line:event.body,
      info:event.event?.tickets?.open ? event.event.tickets.until.slice(5).replace("-",".")+" 멘토링 접수 마감" : event.date,
      action:event.event?.tickets?.open?"멘토링 요청하기":"프로그램 안내 보기",
      href:"/?tab=event&program="+event.event!.key,
    } : {
      title:"창업 지원사업\n한눈에 보기", badge:"정부지원사업", line:"지역 · 창업 단계별 공고",
      info:count ? "상시·수시 포함 "+count+"건" : "지역별 · 분야별 공고 검색",
      action:"지원사업 찾기",href:"/?tab=support",
    },
    {
      title:"내게 맞는\n창업 멘토 찾기", badge:"멘토링", line:"사업계획서부터 투자 발표까지",
      info:mentors?"활동 멘토 "+mentors+"명":"분야별 멘토단", href:"/?tab=mentor#crew", action:"멘토 보기", shape:"mentor"
    },
    {title:"창업자끼리\n묻고 답하기", badge:"커뮤니티", line:"준비하는 사람들의 글과 댓글",
      info:BOARD.join(" · "),href:"/?tab=talk",action:"커뮤니티 보기",shape:"pmf"},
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
        <Link className={s.cta} href={current.href}>{current.action}<Orb/></Link>
      </div>
    </div>
    <div className={s.controls}>
      <button onClick={()=>change(-1)} aria-label="이전 추천"><Icon name="prev" size={17}/></button>
      <span className={s.progress} role="img" aria-label={`추천 ${slides.length}개 중 ${index+1}번째`}>
        {slides.map((slide,i)=><i key={slide.href} data-current={i===index||undefined}/>)}
      </span>
      <button onClick={()=>change(1)} aria-label="다음 추천"><Icon name="next" size={17}/></button>
    </div>
  </section>;
}
