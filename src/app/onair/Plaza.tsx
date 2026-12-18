"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { BrandLogo } from "@/components/ui/LogoMark";
import { loginHref, PLAZA_ROLE } from "@/components/member/useMember";
import { koreaMinute } from "@/app/support/catalog";
import type { Plaza as Data } from "@/lib/site/onair";
import { byStatus, categories, directory, links, matches, statusFilters, type StatusFilter, noticeCard, relatedMentors, sections, tabs, type Item, type Tab } from "./directory";
import { useAllNotices, useCollections } from "./collections";
import Spotlight from "./Spotlight";
import People, { EventCrew, Profile } from "./People";
import { Shape, Icon, PosterSkin } from "./Art";
import { coverBackground } from "@/app/pmf/_ui/Cover";
import { MyPosts } from "@/app/pmf/MyPosts";
import s from "./plaza.module.css";

const personal = [{id:"saved",icon:"heart"},{id:"calendar",icon:"calendar"}] as const;
const filters = Object.keys(statusFilters) as StatusFilter[];
const pageSize=12;
// 행사·교육 탭 안의 선택지
const eventViews={home:"전체",live:"진행 중",upcoming:"예정 행사",past:"지난 행사"} as const;
type EventView=keyof typeof eventViews;
const emptyStatus:Record<StatusFilter,string>={home:"",open:"지금 신청할 수 있는 프로그램이 없어요.",
  closing:"7일 안에 마감되는 프로그램이 없어요.",soon:"곧 열리는 프로그램이 없어요. 새 공고가 올라오면 여기에 보여요."};

export default function Plaza({data}:{data:Data}) {
  const params=useSearchParams();
  const selected=params.get("tab")??"home";
  const tab=Object.hasOwn(tabs,selected)?selected as Tab:"home";
  const query=params.get("q")?.slice(0,100)??"";
  const group=filters.find(f=>f===params.get("group"))??"home";
  const home=tab==="home", lookup=tab==="search";

  const [minute,setMinute]=useState(data.minute);
  const [limit,setLimit]=useState(pageSize);
  const [pick,setPick]=useState("");
  const [detail,setDetail]=useState<Item>();
  const [needsLogin,setNeedsLogin]=useState(false);
  const dialog=useRef<HTMLDialogElement>(null);
  const input=useRef<HTMLInputElement>(null);
  const {member,liked,schedule,toggle,ready,busy,refresh,error,activity,importLocal,localCount}=useCollections(tab==="calendar",tab==="saved");
  const appointments=activity.flatMap(a=>{
    const event=a.event?data.events.find(e=>!e.external&&e.key===a.event):undefined;
    if(a.event&&!event) return [];
    const mentor=data.mentors.find(m=>m.slug===a.mentor);
    return [{...a,mentor:mentor?.name,linked:event,day:event?.date??a.date}];
  }).sort((a,b)=>{
    const order=(item:typeof a)=>!item.day?1:
      (item.linked?item.linked.ended:item.day.replaceAll("-","")<minute.slice(0,8))?2:0;
    return order(a)-order(b)||(order(a)===2?-1:1)*(a.day+a.time).localeCompare(b.day+b.time);
  });
  const bookingsCount=tab==="calendar"?appointments.length:0;
  const lists=useMemo(()=>directory(data,minute),[data,minute]);
  const {extra,loading,failed}=useAllNotices(lookup||tab==="saved"||tab==="calendar"||(home&&group!=="home"));
  const searchable=useMemo(()=>{
    if(!extra) return lists.all;
    const current=new Set(lists.support.map(i=>i.notice!.id));
    return [...lists.all,...extra.filter(p=>!current.has(p.id)).map(p=>noticeCard(p,minute))];
  },[extra,lists,minute]);

  useEffect(()=>{
    const tick=()=>setMinute(koreaMinute());
    const timer=setInterval(tick,30000);
    window.addEventListener("pageshow",tick);
    return ()=>{clearInterval(timer);window.removeEventListener("pageshow",tick);};
  },[]);

  // Match a restored tab when returning from a program, including browser back.
  useEffect(()=>{
    if (input.current && input.current.value!==query) input.current.value=query;
  },[query,tab]);
  function navigate(next:Tab,q="",filter="home"){
    const url=new URL("/onair",location.origin);
    if(next!=="home") url.searchParams.set("tab",next);
    if(q) url.searchParams.set("q",q);
    if(filter!=="home") url.searchParams.set("group",filter);
    if(next===tab && (lookup||filter!=="home")) history.replaceState(null,"",url);
    else history.pushState(null,"",url);
    setLimit(pageSize);
    setPick("");
    if((filter==="home"&&group==="home")||next!==tab) window.scrollTo({top:0,behavior:"instant"});
  }

  function open(item?:Item,login=false){
    setDetail(item);setNeedsLogin(login);
    dialog.current?.showModal();
    if(dialog.current) dialog.current.scrollTop=0;
  }
  function heart(item:Item){
    const on=liked.includes(item.id);
    return <button className={s.heart} disabled={!ready||busy} aria-label={item.title+" 관심 저장"} aria-pressed={on}
      onClick={()=>item.notice&&!member?open(undefined,true):toggle(item.id)}>
      <Icon name="heart" size={19} filled={on}/>
    </button>;
  }

  const crew=lookup?data.mentors.filter(m=>matches([m.name,m.title,...m.tags,"멘토링"].join(" "),query)):data.mentors;
  const showCrew=!!crew.length&&(lookup||tab==="mentor"||(home&&group==="home"));
  const eventList=lists.events;
  const mentorEvents=eventList.filter(i=>i.event?.tickets?.open);
  const view=(Object.keys(eventViews) as EventView[]).find(v=>v===params.get("group"))??"home";
  // 행사·교육: 진행 중(멘토링 접수 포함) → 예정 행사 → 지난 행사 (교육 자료는 넣지 않는다)
  const running=(i:Item)=>!!i.event?.tickets?.open||i.event?.state==="live";
  const eventsTab=view==="live"?eventList.filter(running):view==="upcoming"?eventList.filter(i=>!running(i)):
    view==="past"?lists.past:[...eventList,...lists.past];
  const items=(()=>{
    switch(tab){
      case "home": return group==="home"?lists.home:byStatus(searchable,group,minute);
      case "search": return searchable.filter(i=>matches([i.title, i.date,i.place,i.kind,sections[i.group],i.body,
        i.notice?.target,i.notice?.agency,i.notice?.host,i.notice?.stage,i.notice?.form,
        i.event?.mentors.map(slug=>data.mentors.find(m=>m.slug===slug)?.name).join(" ")].join(" "),query));
      case "saved": return searchable.filter(i=>liked.includes(i.id));
      case "calendar": return !ready?[]:searchable.filter(i=>schedule.includes(i.id)&&!appointments.some(a=>a.event===i.event?.key&&a.event))
        .sort((a,b)=>dateOf(a).localeCompare(dateOf(b)));
      case "event": return eventsTab;
      case "mentor": return mentorEvents;
      default: return lists[tab];
    }
  })();
  const shown=home&&group==="home"&&!params.has("more")?4:limit;
  const currentLinks=home?undefined:links[tab];
  const dated=detail && (detail.notice?.end ? detail.notice.end >= minute : !!dateOf(detail));
  const related=detail?relatedMentors(data,detail):[];
  const scheduled=detail&&schedule.includes(detail.id);
  const mine=personal.map(({id,icon})=><button key={id} onClick={()=>navigate(id)} aria-pressed={tab===id}>
    <Icon name={icon}/>{tabs[id]}{(id==="saved"?liked.length:schedule.length+appointments.length)>0&&<i/>}</button>);
  // Guests go straight to the login page; members get their MY panel.
  const my=member===null?<Link className={s.my} href={loginHref}><Icon name="user"/>MY</Link>:
    <button className={s.my} onClick={()=>open()}><Icon name="user"/>MY</button>;
  function changePage(){
    if(shown===4) history.replaceState(null,"","/onair?more=1");
    else setLimit(v=>v+pageSize);
  }
  const more=items.length>shown&&<button className={s.more} onClick={changePage}>
    {shown===4?"전체 보기":"더 보기"}<Icon name="next" size={16}/></button>;
  const workspace=member?.home??loginHref;
  return <div className={s.plaza}>
    <header className={s.header}>
      <div className={s.width}>
        <div className={s.top}>
          <Link href="/" aria-label="온에어플래닛 홈"><BrandLogo className={s.logo}/></Link>
          <form className={s.search} role="search" onSubmit={e=>{e.preventDefault();navigate("search",input.current?.value??"");input.current?.blur();}}>
            <input type="search" ref={input} placeholder="행사, 멘토, 지원사업을 검색해 보세요" aria-label="광장 통합 검색"
              defaultValue={query} maxLength={100}
              onChange={e=>navigate(e.target.value?"search":"home",e.target.value)}/>
            <button aria-label="검색"><Icon name="search" size={23}/></button>
          </form>
          <div className={s.tools}>{mine}{my}</div>
        </div>
        <div className={s.menu}>
          <nav aria-label="광장 메뉴">{categories.map(t=><button key={t} aria-current={tab===t?"page":undefined} onClick={()=>navigate(t)}>
            {t==="home"&&<><i/><span>ON AIR</span></>}{sections[t]}</button>)}</nav>
          <Link href="/universe"><Icon name="cube" size={17}/>3D로 둘러보기</Link>
        </div>
      </div>
    </header>
    <main className={s.width}>
      {home&&<Spotlight event={eventList[0]} count={lists.support.length} mentors={data.mentors.length}/>}
      <section className={s.block} id="live">
        <div className={s.heading}>
          <h2 aria-live="polite">{home?"프로그램 찾기":lookup?(query?"‘"+query+"’ 검색 결과":"전체 탐색"):tabs[tab]}
            {(!home||group!=="home")&&tab!=="mentor"&&<small>{items.length+bookingsCount+(lookup?crew.length:0)}</small>}</h2>
          {home&&<div className={s.filters}>{filters.map(g=>
            <button key={g} aria-pressed={group===g} onClick={()=>navigate("home","",g)}>{statusFilters[g]}</button>)}</div>}
          {tab==="event"&&<div className={s.filters}>{(Object.keys(eventViews) as EventView[]).map(v=>
            <button key={v} aria-pressed={view===v} onClick={()=>navigate("event","",v)}>{eventViews[v]}</button>)}</div>}
          {shown===4&&more}
        </div>
        {currentLinks&&<nav aria-label="관련 서비스" className={s.links}>{currentLinks.map(([label,url])=><Link key={label} href={url}>{label}<Icon name="arrow" size={16}/></Link>)}</nav>}
        {tab==="pmf"&&<>
          <p className="mb-5 break-keep text-sm text-mute">{data.ideas.length?"창업자가 아이디어를 상품 상세페이지처럼 올리면, 그 상황을 겪어 본 사람들이 자기 경험으로 답해요. 공명이 높을수록 시장이 반응한다는 뜻이에요.":"아직 공개된 아이디어가 없어요. 아이디어를 상품 상세페이지처럼 올리면, 겪어 본 사람들이 경험으로 답해 방향을 잡아 줘요."}</p>
          <MyPosts/>
        </>}
        {(tab==="saved"||tab==="calendar")&&ready&&<div className={s.links}>
          <p>{member?tab==="calendar"?"가입한 이메일로 신청한 행사와 멘토링 예약을 자동으로 보여드립니다.":"로그인한 계정에 저장되어 다른 기기에서도 볼 수 있습니다.":"로그인하면 다른 기기에서도 관심과 일정을 확인할 수 있습니다."}</p>
          {(!member||tab==="calendar")&&<Link href={workspace}>{member?"워크스페이스":"로그인"} →</Link>}
          {member&&localCount>0&&<button disabled={busy} onClick={importLocal}>이 기기에 저장한 {localCount}개 가져오기</button>}
        </div>}
        {error&&<button role="alert" className={s.request} onClick={refresh}>{error} 다시 시도</button>}
        {tab==="calendar"&&bookingsCount>0&&<section className={s.agenda}>
          <h3>신청·예약 내역</h3>
          {appointments.map((a,index)=><Link key={index} href={a.linked?.href??workspace}>
            <span>{a.status}</span>
            <div><strong>{a.linked?.name??a.title}</strong>
              <p>{a.linked?"행사 기간 "+a.linked.when:[a.date||"날짜 협의 중",a.time].join(" ")}</p>
              {a.mentor&&<p>{a.mentor} 멘토{a.linked?" · 상담 일정 별도 협의":""}</p>}
            </div><Icon name="next" size={18}/>
          </Link>)}
          {!!items.length&&<h3>직접 담은 일정</h3>}
        </section>}
        {(!ready&&!error&&(tab==="calendar"||tab==="saved"))?<p role="status">{tabs[tab]} 불러오는 중…</p>:loading&&<p role="status">전체 지원사업을 불러오고 있어요.</p>}
        {failed&&<Link href="/support">일부 공고를 불러오지 못했습니다. 지원사업에서 확인하기 →</Link>}
        <div className={s.grid} data-posters={tab==="event"||undefined}>
          {items.slice(0,shown).map(i=><article key={i.id} className={s.card}>
            <button className={s.cardBody} onClick={()=>open(i)}>
              <div className={s.photo} data-poster={!!i.event?.poster} data-notice={!!i.notice&&!(home&&group==="home")}
                style={i.event&&!i.event.poster?undefined:i.idea?{backgroundImage:coverBackground(i.idea.id)}:{backgroundImage:i.notice&&!(home&&group==="home")?noticeBackground(i.notice.id):`url("${i.photo}")`}}>
                {i.event&&!i.event.poster&&<PosterSkin event={i.event}/>}
                {i.shape&&<Shape id={i.shape}/>}
                <span>{i.notice&&!(home&&group==="home")?i.notice.form.split(" · ")[0]||i.kind:i.kind}</span>
                {i.notice&&!(home&&group==="home")&&<b>{i.notice.district||i.notice.region}<em>{i.notice.agency||i.notice.host}</em></b>}
              </div>
              <h3>{i.title}</h3>
              <p><span>{i.date}</span>{i.place&&<><i/><span>{i.place}</span></>}</p>
            </button>
            {i.event&&<EventCrew slugs={i.event.mentors} mentors={data.mentors}/>}
            {heart(i)}
          </article>)}
        </div>
        {shown!==4&&more&&<div className={s.load}>{more}</div>}
        {!items.length&&!bookingsCount&&ready&&!showCrew&&!loading&&<div className={s.empty}>
          <p>{tab==="calendar"?"아직 담은 일정이 없어요.":tab==="saved"?"관심 있는 프로그램의 하트를 눌러 보세요.":lookup?"검색어와 일치하는 결과가 없어요.":home&&group!=="home"?emptyStatus[group]:"현재 진행 중이거나 예정된 행사가 없습니다."}</p>
          <button className={s.cta} onClick={()=>navigate("home")}>프로그램 둘러보기</button>
        </div>}
      </section>
      {showCrew&&<People key={tab+query} data={data} people={crew} member={member} pick={pick} select={setPick}/>}
      <footer className={s.foot}>© 온에어플래닛
        <Link href="/mentoring/inquiry">프로젝트 의뢰</Link>
        <Link href={workspace}>{member?"내 워크스페이스":"로그인"}</Link>
        <Link href="/universe">3D로 둘러보기 ↗</Link>
      </footer>
    </main>
    <nav className={s.dock} aria-label="바로가기">
      <button aria-pressed={home} onClick={()=>navigate("home")}><Icon name="home"/>광장</button>
      <button aria-pressed={lookup} onClick={()=>{navigate("search");requestAnimationFrame(()=>input.current?.focus());}}><Icon name="search"/>탐색</button>
      {mine}{my}
    </nav>
    <dialog ref={dialog} className={s.modal} aria-label={detail?.title||"MY"} onClick={e=>{
      if(e.target===dialog.current||(e.target as HTMLElement).closest("a"))dialog.current?.close();
    }}>
      <div>
        <button className={s.close} aria-label="닫기" onClick={()=>dialog.current?.close()}><Icon name="close"/></button>
        {detail?<><p className={s.eyebrow}>{detail.kind}</p>
          <h2>{detail.title}</h2>
          <p className={s.when}>{detail.event?.when??detail.date} {detail.place}</p>
          {detail.notice?<><p>주관 기관　{detail.notice.agency||detail.notice.host}</p><p>지원 분야　{detail.notice.form}</p>
            <p>지원 대상　{detail.notice.target}</p><p>신청 기간　{detail.notice.period}</p></>:<p>{detail.body}</p>}
          {detail.event?.tickets?.open&&<Link className={s.request} href={detail.href+"#request"}>
            멘토링 요청하기 → {detail.event.tickets.left!==null&&detail.event.tickets.left+"장 남음"} · {detail.event.tickets.until} 마감
          </Link>}
          <div className={s.actions}>{heart(detail)}
            {detail.event?.external?<a className={s.cta} href={detail.href} target="_blank" rel="noopener noreferrer">{detail.action} ↗</a>:
            <Link className={s.cta} href={detail.href}>{detail.action} →</Link>}
          </div>
          {(dated||scheduled)&&<button className={s.saveDate} disabled={!ready||busy} onClick={()=>toggle(detail.id,true)}>
            {scheduled?"내 일정에서 빼기":"내 일정에 담기"} · 신청과 별도로 저장됩니다
          </button>}
          {error&&<p role="alert">{error}</p>}
          {!!related.length&&detail.id!=="crew"&&<div className={s.related}>
            <strong>{detail.event?"참여 멘토·연사":"관련 분야 멘토"}</strong>
            {related.map(m=><Profile key={m.slug} m={m}/>)}
          </div>}
          {detail.event&&<Link className={s.request} href="/onair?tab=support">접수 중인 지원사업 보기 →</Link>}
        </>:<><h2>MY</h2>
          <p>{needsLogin?"지원사업을 관심 목록에 저장하려면 로그인해 주세요.":member?PLAZA_ROLE[member.role]:"관심 프로그램과 일정을 확인하세요."}</p>
          <div className={s.links}>{personal.map(({id,icon})=><button key={id} onClick={()=>{dialog.current?.close(); navigate(id);}}><Icon name={icon} size={16}/>{tabs[id]}</button>)}</div>
          <Link className={s.cta} href={workspace}>{member?"내 워크스페이스":"로그인"} <Icon name="arrow"/></Link></>}
      </div>
    </dialog>
  </div>;
}

function dateOf(item:Item){
  if(item.notice?.end) return item.notice.end;
  if(item.event?.tickets?.open&&item.event.ended) return item.event.tickets.until.replaceAll("-","");
  return item.event&&!item.event.ended?item.event.date.replaceAll("-",""):"";
}

function noticeBackground(id:number) {
  const hue=[211,248,183,264,221,196][id%6];
  return `radial-gradient(ellipse 90% 70% at 92% 95%, hsl(${hue+42} 96% 74% / .82), transparent),linear-gradient(124deg,hsl(${hue} 60% 27%),hsl(${hue} 79% 55%))`;
}
