"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { BrandLogo } from "@/components/ui/LogoMark";
import { universeHref } from "@/app/support/journey";
import { MyButton, MyMenu } from "@/components/member/MyMenu";
import { loginHref, personalTabs } from "@/components/member/useMember";
import { koreaMinute } from "@/app/support/catalog";
import type { Plaza as Data } from "@/lib/site/onair";
import { categories, directory, links, matches, noticeCard, relatedMentors, sections, tabs, type Item, type Tab } from "./directory";
import { useAllNotices, useCollections } from "./collections";
import Spotlight from "./Spotlight";
import People, { EventCrew, Profile } from "./People";
import { Shape, Icon, PosterSkin } from "./Art";
import { coverBackground } from "@/app/pmf/_ui/Cover";
import { MyPosts } from "@/app/pmf/MyPosts";
import s from "./plaza.module.css";

import { All, GrantBoard, GrantSummary, PlazaIndex, Showroom } from "./PlazaSections";
import { InvestorBoard, SupportSwitch } from "./InvestorBoard";
import { WorkspaceDialog } from "../universe/WorkspaceDialog";
import { benefitOf } from "./benefits";
import c from "./sections.module.css";

const pageSize=12;
// 행사·교육 탭 안의 선택지
const eventViews={home:"전체",live:"진행 중",upcoming:"예정 행사",past:"지난 행사"} as const;
type EventView=keyof typeof eventViews;
export default function Plaza({data,investorCount}:{data:Data;investorCount:number}) {
  const params=useSearchParams();
  const selected=params.get("tab")??"home";
  const tab=Object.hasOwn(tabs,selected)?selected as Tab:"home";
  const query=params.get("q")?.slice(0,100)??"";
  const group=params.get("group")??"home";
  const investors=tab==="support"&&group==="investors";
  const [historyOpen,setHistoryOpen]=useState(false);
  const home=tab==="home", lookup=tab==="search";

  const [minute,setMinute]=useState(data.minute);
  const [limit,setLimit]=useState(pageSize);
  const [pick,setPick]=useState("");
  const [detail,setDetail]=useState<Item>();
  const myDialog=useRef<HTMLDialogElement>(null);
  const dialog=useRef<HTMLDialogElement>(null);
  const input=useRef<HTMLInputElement>(null);
  const {member,liked,schedule,recorded,toggle,ready,busy,refresh,error,activity,importLocal,localCount}=useCollections(tab==="calendar",tab==="saved");
  const savedInvestors=tab==="saved"?liked.filter(id=>id.startsWith("investor:")):[];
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
  const {extra,loading,failed}=useAllNotices(lookup||tab==="saved"||tab==="calendar");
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
    if(next===tab && (lookup||(next==="event"&&filter!=="home"))) history.replaceState(null,"",url);
    else history.pushState(null,"",url);
    setLimit(pageSize);
    setPick("");
    if((filter==="home"&&group==="home")||next!==tab) window.scrollTo({top:0,behavior:"instant"});
  }

  function promptLogin(){
    dialog.current?.close();
    myDialog.current?.showModal();
  }
  function open(item:Item){
    setDetail(item);
    dialog.current?.showModal();
    if(dialog.current) dialog.current.scrollTop=0;
  }
  function heart(item:Pick<Item,"id"|"title"|"notice">){
    const on=liked.includes(item.id);
    return <button className={s.heart} disabled={!ready||busy} aria-label={item.title+(on?" 관심 해제":" 관심 저장")} aria-pressed={on}
      onClick={()=>!member&&(item.notice||item.id.startsWith("investor:"))?promptLogin():toggle(item.id)}>
      <Icon name="heart" size={19} filled={on}/>
    </button>;
  }

  const crew=tab==="saved"?data.mentors.filter(m=>liked.includes("mentor:"+m.slug))
    :lookup?data.mentors.filter(m=>matches([m.name,m.title,...m.tags,"멘토링"].join(" "),query)):data.mentors;
  const showCrew=!!crew.length&&(lookup||tab==="saved"||tab==="mentor"||home);
  const eventList=lists.events;
  const mentorEvents=eventList.filter(i=>i.event?.tickets?.open);
  const view=(Object.keys(eventViews) as EventView[]).find(v=>v===params.get("group"))??"home";
  // 행사·교육: 진행 중(멘토링 접수 포함) → 예정 행사 → 지난 행사 (교육 자료는 넣지 않는다)
  const running=(i:Item)=>!!i.event?.tickets?.open||i.event?.state==="live";
  const eventsTab=view==="live"?eventList.filter(running):view==="upcoming"?eventList.filter(i=>!running(i)):
    view==="past"?lists.past:[...eventList,...lists.past];
  const items=(()=>{
    switch(tab){
      case "home": return [];
      case "search": return searchable.filter(i=>matches([i.title, i.date,i.place,i.kind,sections[i.group],i.body,
        i.notice?.highlights?.items.join(" "),i.notice?.highlights?.terms.join(" "),
        i.notice?.highlights?.contribution?.join(" "),i.notice?.highlights?.eligibility?.join(" "),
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
  const shown=limit;
  const visible=home?[...eventList,...lists.past].slice(0,4):items.slice(0,shown);
  // 한 줄에 행사와 다른 프로그램이 섞여도 이미지와 제목의 시작선을 맞춘다.
  const posterRows=new Set(visible.flatMap((item,index)=>item.event?[Math.floor(index/4)]:[]));
  const currentLinks=home?undefined:links[tab];
  const dated=detail && (detail.notice?.end ? detail.notice.end >= minute : !!dateOf(detail));
  const related=detail?relatedMentors(data,detail):[];
  const scheduled=detail&&schedule.includes(detail.id);
  const marked=!!detail&&recorded.includes(detail.id);
  const canRecord=detail?.notice || (detail?.event && detail.event.state!=="upcoming");
  const mine=personalTabs.map(({id,icon,label})=><button key={id} onClick={()=>navigate(id)} aria-pressed={tab===id}>
    <Icon name={icon}/>{label}{(id==="saved"?liked.length:schedule.length+appointments.length)>0&&<i/>}</button>);
  // Guests go straight to the login page; members get their MY panel.
  const my=member===null?<Link className={s.my} href={loginHref}><Icon name="user"/>MY</Link>:
    <MyButton className={s.my} dialog={myDialog} dot={liked.length+schedule.length+appointments.length>0} />;
  const more=items.length>shown&&<button className={s.more} onClick={()=>setLimit(v=>v+pageSize)}>
    더 보기<Icon name="next" size={16}/></button>;
  const workspace=member ? universeHref : loginHref;
  const people=showCrew&&<People key={tab+query} data={data} people={crew} pick={pick} select={setPick}
        all={home?<All tab="mentor" navigate={navigate}/>:null} savedOnly={tab==="saved"} corner={m=>heart({id:"mentor:"+m.slug,title:m.name+" 멘토"})}/>;
  const grid=tab!=="support"&&tab!=="pmf"&&<div className={home?s.grid+" "+c.rail:s.grid}>
          {visible.map((i,index)=><article key={i.id} className={s.card}
            data-portrait={posterRows.has(Math.floor(index/4)) || undefined}>
            <button className={s.cardBody} onClick={()=>open(i)}>
              <div className={s.photo} data-poster={!!i.event?.poster} data-notice={!!i.notice}
                style={i.event&&!i.event.poster?undefined:i.idea?{backgroundImage:coverBackground(i.idea.id)}:{backgroundImage:i.notice?noticeBackground(i.notice.id):`url("${i.photo}")`}}>
                {i.event&&!i.event.poster&&<PosterSkin event={i.event}/>}
                {i.shape&&<Shape id={i.shape}/>}
                <span>{i.notice?benefitOf(i.notice).label:i.kind}</span>
                {i.notice&&<b>{i.notice.district||i.notice.region}<em>{i.notice.agency||i.notice.host}</em></b>}
              </div>
              <h3>{i.title}</h3>
              {i.notice?.highlights && <span className={c.compactOffer}>{[...i.notice.highlights.items, ...i.notice.highlights.terms].join(" · ")}</span>}
              <p><span>{i.date}</span>{i.place&&<><i/><span>{i.place}</span></>}</p>
            </button>
            {i.event&&<EventCrew slugs={i.event.mentors} mentors={data.mentors}/>}
            {heart(i)}
          </article>)}
        </div>;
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
          <div className={s.tools}>{my}</div>
        </div>
        <div className={s.menu}>
          <nav aria-label="광장 메뉴">{categories.map(t=><button key={t} aria-current={tab===t?"page":undefined} onClick={()=>navigate(t)}>
            {t==="home"&&<><i/><span>ON AIR</span></>}{sections[t]}</button>)}</nav>
        </div>
      </div>
    </header>
    <main className={s.width}>
      {error&&<button role="alert" className={s.request} onClick={refresh}>{error} 다시 시도</button>}
      {home?<div className={c.square}>
        <Spotlight event={eventList[0]} count={lists.support.length} mentors={data.mentors.length}/>
        <PlazaIndex events={eventList.length} past={lists.past.length} mentors={crew.length} grants={lists.support.length} ideas={lists.pmf.length}/>
        {!!visible.length&&<section className={s.block} id="live">
          <div className={s.heading}>
            <h2>행사·교육<small>{eventList.length?eventList.length+"건":"지난 행사"}</small></h2>
            <All tab="event" navigate={navigate}/>
          </div>
          {grid}
        </section>}
        {people}
        <section className={s.block} id="grants">
          <div className={s.heading}>
            <h2>정부지원사업<small>{lists.support.length}건</small></h2>
            <All tab="support" navigate={navigate}/>
          </div>
          <GrantBoard items={lists.support} minute={minute} open={open} heart={heart} preview/>
        </section>
        <section className={s.block} id="showroom">
          <div className={s.heading}>
            <h2>PMF 참여{!!lists.pmf.length&&<small>{lists.pmf.length}개</small>}</h2>
            <All tab="pmf" navigate={navigate}/>
          </div>
          <Showroom items={lists.pmf.slice(0,4)} heart={heart} preview/>
        </section>
      </div>:<>
      <section className={s.block} id="live">
        {tab==="support"?<SupportSwitch investors={investors} programs={lists.support.length} firms={investorCount}
          change={show=>navigate("support","",show?"investors":"home")}/>:<div className={s.heading}>
          <h2 aria-live="polite">{lookup?(query?"‘"+query+"’ 검색 결과":"전체 탐색"):tabs[tab]}
            {tab!=="mentor"&&<small>{items.length+bookingsCount+savedInvestors.length+(showCrew?crew.length:0)}</small>}</h2>
          {tab==="event"&&<div className={s.filters}>{(Object.keys(eventViews) as EventView[]).map(v=>
            <button key={v} aria-pressed={view===v} onClick={()=>navigate("event","",v)}>{eventViews[v]}</button>)}</div>}
        </div>}
        {currentLinks&&<nav aria-label="관련 서비스" className={s.links}>{currentLinks.map(([label,url])=><Link key={label} href={url}>{label}<Icon name="arrow" size={16}/></Link>)}</nav>}
        {tab==="pmf"&&<MyPosts/>}
        {(tab==="saved"||tab==="calendar")&&ready&&<div className={s.links}>
          <p>{member?tab==="calendar"?"가입한 이메일로 신청한 행사와 멘토링 예약을 자동으로 보여드립니다.":"로그인한 계정에 저장되어 다른 기기에서도 볼 수 있습니다.":"로그인하면 다른 기기에서도 관심과 일정을 확인할 수 있습니다."}</p>
          <Link href={workspace}>{member?"내 워크스페이스":"로그인"} →</Link>
          {member&&<button onClick={()=>setHistoryOpen(true)}>내 활동 보기 <Icon name="arrow" size={16}/></button>}
          {member&&localCount>0&&<button disabled={busy} onClick={importLocal}>이 기기에 저장한 {localCount}개 가져오기</button>}
        </div>}
        {tab==="calendar"&&bookingsCount>0&&<section className={s.agenda}>
          <h3>신청·예약 내역</h3>
          {appointments.map((a,index)=><Link key={index} href={a.linked?.href??member?.home??loginHref}>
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
        {tab==="support"?<>
          <div hidden={investors}><GrantBoard items={items} minute={minute} open={open} heart={heart}/></div>
          <InvestorBoard active={investors} heart={heart}/>
        </>:
          tab==="pmf"?<Showroom items={visible} heart={heart}/>:grid}
        {!!savedInvestors.length&&<section className={s.block}>
          <div className={s.heading}><h2>관심 투자사<small>{savedInvestors.length}곳</small></h2></div>
          <InvestorBoard active saved={savedInvestors} heart={heart}/>
        </section>}
        {tab!=="support"&&more&&<div className={s.load}>{more}</div>}
        {tab!=="support"&&tab!=="pmf"&&!items.length&&!bookingsCount&&!savedInvestors.length&&ready&&!showCrew&&!loading&&<div className={s.empty}>
          <p>{tab==="calendar"?"아직 담은 일정이 없어요.":tab==="saved"?"관심 있는 항목의 하트를 눌러 보세요.":lookup?"검색어와 일치하는 결과가 없어요.":"현재 진행 중이거나 예정된 행사가 없습니다."}</p>
          <button className={s.cta} onClick={()=>navigate("home")}>광장 둘러보기</button>
        </div>}
      </section>
      {people}
      </>}
      <footer className={s.foot}>© 온에어플래닛
        <Link href="/mentoring/inquiry">프로젝트 의뢰</Link>
        <Link href={workspace}>{member?"내 워크스페이스":"로그인"}</Link>
      </footer>
    </main>
    <nav className={s.dock} aria-label="바로가기">
      <button aria-pressed={home} onClick={()=>navigate("home")}><Icon name="home"/>광장</button>
      <button aria-pressed={lookup} onClick={()=>{navigate("search");requestAnimationFrame(()=>input.current?.focus());}}><Icon name="search"/>탐색</button>
      {mine}{my}
    </nav>
    <MyMenu dialog={myDialog} member={member} onPersonal={id=>id==="history"?setHistoryOpen(true):navigate(id)} needsLogin={member===null}
      marks={{saved:liked.length>0,calendar:schedule.length+appointments.length>0}} />
    {historyOpen&&member&&<WorkspaceDialog initial="history" onClose={()=>setHistoryOpen(false)}/>}
    <dialog ref={dialog} className={s.modal} aria-label={detail?.title} onClick={e=>{
      if(e.target===dialog.current||(e.target as HTMLElement).closest("a"))dialog.current?.close();
    }}>
      <div>
        <button className={s.close} aria-label="닫기" onClick={()=>dialog.current?.close()}><Icon name="close"/></button>
        {detail&&<><p className={s.eyebrow}>{detail.kind}</p>
          <h2>{detail.title}</h2>
          <p className={s.when}>{detail.event?.when??detail.date} {detail.place}</p>
          {detail.notice?<><div className={c.benefit}>
            <GrantSummary notice={detail.notice}/>
            <details open={!detail.notice.highlights}>
              <summary>공고의 지원 내용</summary>
              <p>{detail.notice.benefit?.split("| 개요:")[0].replace(/\s+\/\s+-\s+/g,"\n· ")||detail.notice.form}</p>
              {detail.notice.highlights && <p>지원 대상　{detail.notice.target || "공고문에서 확인하세요."}</p>}
            </details>
          </div><p>주관 기관　{detail.notice.agency||detail.notice.host}</p><p>지원 분야　{detail.notice.form}</p>
            {!detail.notice.highlights && <p>지원 대상　{detail.notice.target}</p>}<p>신청 기간　{detail.notice.period}</p></>:<p>{detail.body}</p>}
          {detail.event?.tickets?.open&&<Link className={s.request} href={detail.href+"#request"}>
            멘토링 요청하기 → {detail.event.tickets.left!==null&&detail.event.tickets.left+"장 남음"} · {detail.event.tickets.until} 마감
          </Link>}
          <div className={s.actions}>{heart(detail)}
            {detail.event?.external?<a className={s.cta} href={detail.href} target="_blank" rel="noopener noreferrer">{detail.action} ↗</a>:
            <Link className={s.cta} href={detail.href}>{detail.action} →</Link>}
          </div>
          {(dated||scheduled)&&<button className={s.saveDate} disabled={!ready||busy} onClick={()=>toggle(detail.id,"schedule")}>
            {scheduled?"내 일정에서 빼기":"내 일정에 담기"} · 신청과 별도로 저장됩니다
          </button>}
          {member&&(canRecord||marked)&&<div className={c.record}>
            <button disabled={!ready||busy} aria-pressed={marked} onClick={()=>toggle(detail.id,"recorded")}>
              <Icon name="check" size={17}/>
              {marked?"내 활동에서 기록 삭제":detail.notice?"이미 신청한 사업으로 기록":"참석한 행사로 기록"}
            </button>
            <small>{marked?"내 워크스페이스에 직접 기록한 활동입니다.":"내 활동에만 저장되며 실제 신청은 따로 해야 합니다."}</small>
          </div>}
          {error&&<p role="alert">{error}</p>}
          {!!related.length&&detail.id!=="crew"&&<div className={s.related}>
            <strong>{detail.event?"참여 멘토·연사":"관련 분야 멘토"}</strong>
            {related.map(m=><Profile key={m.slug} m={m}/>)}
          </div>}
          {detail.event&&<Link className={s.request} href="/onair?tab=support">접수 중인 지원사업 보기 →</Link>}
        </>}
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
