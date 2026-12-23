"use client";

import { PolicyLinks } from "@/components/PolicyLinks";
import { Orb } from "@/components/ui/Orb";
import { LoginLink, useLoginView } from "@/components/member/LoginLink";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { BrandLogo } from "@/components/ui/LogoMark";
import { BusinessInfo } from "@/components/BusinessInfo";
import { brand } from "@/content/site";
import { universeHref } from "@/app/support/journey";
import { CollectionLogin, MyButton, MyMenu } from "@/components/member/MyMenu";
import { loginHref } from "@/components/member/useMember";
import { defaultGrants } from "./grantFilters";
import { getStatus, koreaMinute } from "@/app/support/catalog";
import type { Plaza as Data } from "@/lib/site/onair";
import { directory, links, matches, noticeCard, relatedMentors, sections, tabs, type Item, type Tab } from "./directory";
import { useAllNotices, useCollections } from "./collections";
import Spotlight from "./Spotlight";
import People, { EventCrew, Profile } from "./People";
import { Shape, Icon, PosterSkin } from "./Art";
import { coverBackground } from "@/app/pmf/_ui/Cover";
import { STAGES } from "@/lib/pmf/showroom";
import { MyPosts } from "@/app/pmf/MyPosts";
import s from "./plaza.module.css";

import { All, GrantBoard, GrantSummary, PlazaDock, PlazaIndex, Showroom } from "./PlazaSections";
import { BoardFilters } from "./BoardFilters";
import { InvestorBoard, SupportSwitch } from "./InvestorBoard";
import { WorkspaceDialog } from "../universe/WorkspaceDialog";
import { benefitOf } from "./benefits";
import c from "./sections.module.css";
import { useStagger } from "./useStagger";
import { useParallax } from "./useParallax";
import { Moon, Saturn } from "@/components/ui/toggles/Marks";
import { useMagnetic } from "./useMagnetic";
import { EasterEgg } from "./EasterEgg";

const pageSize=12;
// 프로그램 탭 안의 선택지
const eventViews={home:"전체",live:"진행 중",upcoming:"예정",past:"지난 프로그램"} as const;
type EventView=keyof typeof eventViews;
const pmfViews={home:"전체",...STAGES};
type PmfView=keyof typeof pmfViews;
const eventKeys=Object.keys(eventViews) as EventView[];
const pmfKeys=Object.keys(pmfViews) as PmfView[];

export default function Plaza({data,investorCount}:{data:Data;investorCount:number}) {
  const params=useSearchParams();
  const selected=params.get("tab")??"home";
  const tab=Object.hasOwn(tabs,selected)?selected as Tab:"home";
  const query=params.get("q")?.slice(0,100)??"";
  const group=params.get("group")??"home";
  const investors=tab==="support"&&group==="investors";
  const [previewEvent,setPreviewEvent]=useState<EventView>("home");
  const [conditions,changeGrants]=useState(defaultGrants);
  const [previewStage,setPreviewStage]=useState<PmfView>("home");
  const [workspace,setWorkspace]=useState<"history"|"projects"|null>(null);
  const home=tab==="home", lookup=tab==="search";

  const [minute,setMinute]=useState(data.minute);
  const [limit,setLimit]=useState(pageSize);
  const [detail,setDetail]=useState<Item>();
  const myDialog=useRef<HTMLDialogElement>(null);
  const dialog=useRef<HTMLDialogElement>(null);
  const input=useRef<HTMLInputElement>(null);
  const root=useRef<HTMLDivElement>(null);
  useStagger(root,"main article");
  useParallax(root);
  useMagnetic(root);
  const {member,liked,schedule,recorded,toggle,ready,busy,refresh,error,activity,importLocal,localCount,loginRequired,setLoginRequired}=useCollections(tab==="calendar",tab==="saved");
  const savedInvestors=tab==="saved"?liked.filter(id=>id.startsWith("investor:")):[];
  const appointments=activity.flatMap(a=>{
    if(a.cancelled) return [];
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
  const {extra,loading,failed}=useAllNotices(lookup||!!member&&(tab==="saved"||tab==="calendar"));
  const searchable=useMemo(()=>{
    if(!extra) return lists.all;
    const current=new Set(lists.support.map(i=>i.notice!.id));
    return [...lists.all,...extra.filter(p=>!current.has(p.id)).map(p=>noticeCard(p,minute))];
  },[extra,lists,minute]);
  // 휴대폰: 맨 위 머리줄(로고·검색·MY)은 내려 읽을 때 숨고, 위로 올리면 다시 나온다.
  const [headerHidden,setHeaderHidden]=useState(false);
  useEffect(()=>{
    const phone=window.matchMedia("(max-width:700px)");
    let last=window.scrollY;
    const onScroll=()=>{
      const y=window.scrollY;
      if(Math.abs(y-last)<8) return;
      setHeaderHidden(phone.matches&&y>last&&y>90&&document.activeElement!==input.current);
      last=y;
    };
    window.addEventListener("scroll",onScroll,{passive:true});
    return ()=>window.removeEventListener("scroll",onScroll);
  },[]);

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
    if(next===tab && (lookup||next==="event"||next==="pmf")) history.replaceState(null,"",url);
    else history.pushState(null,"",url);
    setLimit(pageSize);
    if((filter==="home"&&group==="home")||next!==tab) window.scrollTo({top:0,behavior:"instant"});
  }

  function open(item:Item){
    setDetail(item);
    dialog.current?.showModal();
    if(dialog.current) dialog.current.scrollTop=0;
  }
  useLoginView("plaza", {conditions,limit,previewEvent,previewStage,query,detailId:detail?.id}, saved=>{
    changeGrants(saved.conditions);
    setPreviewEvent(saved.previewEvent);
    setPreviewStage(saved.previewStage);
    setLimit(saved.limit);
    if (lookup && saved.query) {
      const url=new URL(location.href);
      url.searchParams.set("q",saved.query);
      history.replaceState(null,"",url);
    }
    const item=searchable.find(row=>row.id===saved.detailId);
    if (item) open(item);
  }, !lookup || !!extra || failed);
  function heart(item:Pick<Item,"id"|"title"|"notice">){
    const on=liked.includes(item.id);
    return <button className={s.heart} data-fx="star" disabled={!ready||busy} aria-label={item.title+(on?" 관심 해제":" 관심 저장")} aria-pressed={on}
      onClick={()=>toggle(item.id)}>
      <Icon name="heart" size={19} filled={on}/>
    </button>;
  }

  const crew=tab==="saved"?data.mentors.filter(m=>liked.includes("mentor:"+m.slug))
    :lookup?data.mentors.filter(m=>matches([m.name,m.title,...m.tags,"멘토링"].join(" "),query)):data.mentors;
  const showCrew=!!crew.length&&(lookup||tab==="saved"||tab==="mentor"||home);
  const eventList=lists.events;
  const view=home?previewEvent:eventKeys.find(v=>v===group)??"home";
  const stage=home?previewStage:pmfKeys.find(v=>v===group)??"home";
  // 프로그램: 진행 중(멘토링 접수 포함) → 예정 → 지난 프로그램 (교육 자료는 넣지 않는다)
  const running=(i:Item)=>!!i.event?.tickets?.open||i.event?.state==="live";
  const eventsByView={
    home:[...eventList,...lists.past],
    live:eventList.filter(running),
    upcoming:eventList.filter(i=>!running(i)),
    past:lists.past,
  };
  const pmfItems=stage==="home"?lists.pmf:lists.pmf.filter(i=>i.idea?.stage===stage);
  const programTitle=<BoardFilters art="galaxy" title="프로그램" en="PROGRAMS" label="진행 상태" unit="건" value={view}
    all={home&&<All tab="event" navigate={navigate}/>}
    options={eventKeys.map(id=>({id,label:eventViews[id],count:eventsByView[id].length}))}
    onChange={id=>home?setPreviewEvent(id):navigate("event","",id)}/>;
  const hasIdeas=lists.pmf.length>0;
  const pmfTitle=hasIdeas?<BoardFilters art="resonance" title="PMF 참여" en="PMF SHOWROOM" label="제품 단계" unit="개" value={stage}
    all={home&&<All tab="pmf" navigate={navigate}/>}
    options={pmfKeys.map(id=>({id,label:pmfViews[id],
      count:id==="home"?lists.pmf.length:lists.pmf.filter(i=>i.idea?.stage===id).length}))}
    onChange={id=>home?setPreviewStage(id):navigate("pmf","",id)}/> : <div className={c.filterHeading} data-parallax>
      <h2 className={c.holoTitle}><span className={c.holoEn} aria-hidden="true" data-egg>PMF SHOWROOM</span><span className={c.srOnly}>PMF 참여</span></h2></div>;
  const items=(()=>{
    switch(tab){
      case "home":
      case "event": return eventsByView[view];
      case "pmf": return pmfItems;
      case "search": return searchable.filter(i=>matches([i.title, i.date,i.place,i.kind,sections[i.group],i.body,
        i.notice?.highlights?.items.join(" "),i.notice?.highlights?.terms.join(" "),
        i.notice?.highlights?.contribution?.join(" "),i.notice?.highlights?.eligibility?.join(" "),
        i.notice?.target,i.notice?.agency,i.notice?.host,i.notice?.stage,i.notice?.form,
        i.event?.mentors.map(slug=>data.mentors.find(m=>m.slug===slug)?.name).join(" ")].join(" "),query));
      case "saved": return searchable.filter(i=>liked.includes(i.id));
      case "calendar": return !ready?[]:searchable.filter(i=>schedule.includes(i.id)&&!appointments.some(a=>a.event===i.event?.key&&a.event))
        .sort((a,b)=>dateOf(a).localeCompare(dateOf(b)));
      case "mentor": return [];
      default: return lists[tab];
    }
  })();
  const shown=limit;
  const visible=items.slice(0,home?4:shown);
  // 한 줄에 행사와 다른 프로그램이 섞여도 이미지와 제목의 시작선을 맞춘다.
  const posterRows=new Set(visible.flatMap((item,index)=>item.event?[Math.floor(index/4)]:[]));
  const currentLinks=home?undefined:links[tab];
  const dated=detail && (detail.notice ? !!detail.notice.end && detail.notice.end >= minute : !!dateOf(detail));
  const related=detail?relatedMentors(data,detail):[];
  const scheduled=detail&&schedule.includes(detail.id);
  const marked=!!detail&&recorded.includes(detail.id);
  const canRecord=detail?.notice || (detail?.event && detail.event.state!=="upcoming");
  const my=<MyButton className={s.my} dialog={myDialog} dot={liked.length+schedule.length+appointments.length>0} />;
  const more=items.length>shown&&<button className={s.more} onClick={()=>setLimit(v=>v+pageSize)}>
    더 보기<Icon name="next" size={16}/></button>;
  const people=showCrew&&<People key={tab+query} data={data} people={crew}
        all={home?<All tab="mentor" navigate={navigate}/>:null} savedOnly={tab==="saved"} corner={m=>heart({id:"mentor:"+m.slug,title:m.name+" 멘토"})}/>;
  const grid=tab!=="support"&&tab!=="pmf"&&<div key={view} className={home?s.grid+" "+c.rail:s.grid}>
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
  return <div className={s.plaza} ref={root}>
    <header className={s.header} data-hide={headerHidden||undefined}>
      <div className={s.width}>
        <div className={s.top}>
          <Link href="/" aria-label="온에어플래닛 홈"><BrandLogo className={s.logo}/></Link>
          <form className={s.search} role="search" onSubmit={e=>{e.preventDefault();navigate("search",input.current?.value??"");input.current?.blur();}}>
            <input type="search" ref={input} placeholder="행사, 멘토, 지원사업을 검색해 보세요" aria-label="광장 통합 검색"
              defaultValue={query} maxLength={100}
              onChange={e=>navigate(e.target.value?"search":"home",e.target.value)}/>
            <button aria-label="검색"><Icon name="search" size={23}/></button>
          </form>
          <div className={s.tools}>
            {member===null?<LoginLink className={s.my}><Icon name="user"/>MY</LoginLink>:my}
          </div>
        </div>
      </div>
    </header>
    <PlazaIndex tab={tab} navigate={navigate}/>
    <main className={s.width}>
      {error&&<button role="alert" className={s.request} onClick={refresh}>{error} 다시 시도</button>}
      {home?<div className={c.square}>
        <Spotlight event={eventList[0]} count={lists.support.length} mentors={data.mentors.length} hasIdeas={hasIdeas}/>
        <section className={s.block} id="live">
          {programTitle}
          {visible.length?grid:<p role="status" className={c.none}>해당하는 프로그램이 없습니다.</p>}
        </section>
        {people}
        <section className={s.block} id="grants">
          <GrantBoard conditions={conditions} change={changeGrants} items={lists.support} minute={minute} open={open} heart={heart}
            all={<All tab="support" navigate={navigate}/>}/>
        </section>
        {hasIdeas&&<section className={s.block} id="showroom">
          {pmfTitle}
          <Showroom key={stage} items={pmfItems.slice(0,4)} heart={heart} preview filtered={stage!=="home"}/>
        </section>}
      </div>:<>
      {/* 멘토 탭은 멘토 목록만: 멘토링을 받는 프로그램은 프로그램 탭에 있다. */}
      {tab!=="mentor"&&<section className={s.block} id="live">
        {tab==="support"?<SupportSwitch investors={investors} programs={lists.support.length} firms={investorCount}
          change={show=>navigate("support","",show?"investors":"home")}/>
        :tab==="event"?programTitle
        :tab==="pmf"?pmfTitle
        :<div className={s.heading}>
          <h2 aria-live="polite">{lookup?(query?"‘"+query+"’ 검색 결과":"전체 탐색"):tabs[tab]}
            <small>{items.length+bookingsCount+savedInvestors.length+(showCrew?crew.length:0)}</small></h2>
        </div>}
        {currentLinks&&<nav aria-label="관련 서비스" className={s.links}>{currentLinks.map(([label,url])=><Link key={label} href={url}>{label}<Icon name="arrow" size={16}/></Link>)}</nav>}
        {tab==="pmf"&&<MyPosts/>}
        {(tab==="saved"||tab==="calendar")&&ready&&<div className={s.links}>
          <p>{member?tab==="calendar"?"가입한 이메일로 신청한 행사와 멘토링 예약을 자동으로 보여드립니다.":"로그인한 계정에 저장되어 다른 기기에서도 볼 수 있습니다.":"로그인하면 내 워크스페이스에서 관심 목록과 내 일정, 내 활동을 확인할 수 있어요."}</p>
          {member?<Link href={universeHref}>내 워크스페이스 →</Link>:<LoginLink>로그인 →</LoginLink>}
          {member&&<button onClick={()=>setWorkspace("history")}>내 활동 보기 <Icon name="arrow" size={16}/></button>}
          {member&&localCount>0&&<button disabled={busy} onClick={importLocal}>이 기기에 저장한 {localCount}개 가져오기</button>}
        </div>}
        {tab==="calendar"&&bookingsCount>0&&<section className={s.agenda}>
          <h3>신청·예약 내역</h3>
          {appointments.map((a,index)=><Link key={index} href={a.linked && a.redo ? a.linked.href + "?redo=" + encodeURIComponent(a.redo) + "#request" : a.linked?.href??member?.home??loginHref}>
            <span>{a.status}</span>
            <div><strong>{a.linked?.name??a.title}</strong>
              <p>{a.linked?"프로그램 기간 "+a.linked.when:[a.date||"날짜 협의 중",a.time].join(" ")}</p>
              {a.mentor&&<p>{a.mentor} 멘토{a.linked?" · 상담 일정 별도 협의":""}</p>}
            </div><Icon name="next" size={18}/>
          </Link>)}
          {!!items.length&&<h3>직접 담은 일정</h3>}
        </section>}
        {(!ready&&!error&&(tab==="calendar"||tab==="saved"))?<p role="status">{tabs[tab]} 불러오는 중…</p>:loading&&<p role="status">전체 지원사업을 불러오고 있어요.</p>}
        {failed&&<Link href="/support">일부 공고를 불러오지 못했습니다. 지원사업에서 확인하기 →</Link>}
        {tab==="support"?<>
          <div hidden={investors}><GrantBoard conditions={conditions} change={changeGrants} items={items} minute={minute} open={open} heart={heart}/></div>
          <InvestorBoard active={investors} heart={heart}/>
        </>:
          tab==="pmf"?<Showroom items={visible} heart={heart} filtered={hasIdeas&&stage!=="home"}/>:grid}
        {!!savedInvestors.length&&<section className={s.block}>
          <div className={s.heading}><h2>관심 투자사<small>{savedInvestors.length}곳</small></h2></div>
          <InvestorBoard active saved={savedInvestors} heart={heart}/>
        </section>}
        {tab!=="support"&&more&&<div className={s.load}>{more}</div>}
        {(member||(tab!=="saved"&&tab!=="calendar"))&&tab!=="support"&&tab!=="pmf"&&!items.length&&!bookingsCount&&!savedInvestors.length&&ready&&!showCrew&&!loading&&<div className={s.empty}>
          <p>{tab==="calendar"?"아직 담은 일정이 없어요.":tab==="saved"?"관심 있는 항목의 하트를 눌러 보세요.":lookup?"검색어와 일치하는 결과가 없어요.":"해당하는 프로그램이 없습니다."}</p>
          <button className={s.cta} onClick={()=>navigate("home")}>광장 둘러보기<Orb/></button>
        </div>}
      </section>}
      {people}
      </>}
      <footer className={s.foot}>
        <div className={s.company}>
          <strong>{brand.nameKo}<span>{brand.nameEn}</span></strong>
          <BusinessInfo/>
          <PolicyLinks/>
          <p>
            <a href={"mailto:"+brand.email}>{brand.email}</a>
            <a href={"tel:"+brand.phone.replaceAll(".","")}>{brand.phone}</a>
          </p>
        </div>
        <small>© {new Date().getFullYear()} {brand.nameEn}</small>
      </footer>
    </main>
    <PlazaDock className={s.dock} tab={tab} active={!lookup} navigate={navigate}/>
    <EasterEgg root={root}/>
    {loginRequired&&<CollectionLogin onClose={()=>setLoginRequired(false)}/>}
    <MyMenu dialog={myDialog} member={member} onPersonal={id=>id==="history"||id==="projects"?setWorkspace(id):navigate(id)}
      marks={{saved:liked.length>0,calendar:schedule.length+appointments.length>0}} />
    {workspace&&member&&<WorkspaceDialog initial={workspace} onClose={()=>setWorkspace(null)}/>}
    <dialog ref={dialog} onClose={()=>setDetail(undefined)} className={s.modal} aria-label={detail?.title} onClick={e=>{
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
              <summary>공고의 지원 내용<Saturn size={24}/></summary>
              <p>{detail.notice.benefit?.split("| 개요:")[0].replace(/\s+\/\s+-\s+/g,"\n· ")||detail.notice.form}</p>
              {detail.notice.highlights && <p>지원 대상　{detail.notice.target || "공고문에서 확인하세요."}</p>}
            </details>
          </div><p>주관 기관　{detail.notice.agency||detail.notice.host}</p><p>지원 분야　{detail.notice.form}</p>
            {!detail.notice.highlights && <p>지원 대상　{detail.notice.target || "공고문에서 확인하세요."}</p>}<p>신청 기간　{detail.notice.period}</p>
            {getStatus(detail.notice,minute)==="수시 공고" && <p>모집 여부와 잔여 예산은 신청 전에 주관 기관에 확인해 주세요.</p>}</>:<p>{detail.body}</p>}
          {detail.event?.tickets?.open&&<Link className={s.request} href={detail.href+"#request"}>
            멘토링 요청하기 → {detail.event.tickets.left!==null&&detail.event.tickets.left+"장 남음"} · {detail.event.tickets.until} 마감
          </Link>}
          <div className={s.actions}>{heart(detail)}
            {detail.event?.external?<a className={s.cta} href={detail.href} target="_blank" rel="noopener noreferrer">{detail.action}<Orb to="out"/></a>:
            <Link className={s.cta} href={detail.href}>{detail.action}<Orb/></Link>}
          </div>
          {(dated||scheduled)&&<button className={s.saveDate} disabled={!ready||busy} onClick={()=>toggle(detail.id,"schedule")}>
            <Moon full={!!scheduled}/>{scheduled?"내 일정에서 빼기":"내 일정에 담기"} · 신청과 별도로 저장됩니다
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
