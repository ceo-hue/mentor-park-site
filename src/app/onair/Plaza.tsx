"use client";

import { useViewed, Views } from "@/components/Views";
import { Orb } from "@/components/ui/Orb";
import { useLoginView } from "@/components/member/LoginLink";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { BrandLogo } from "@/components/ui/LogoMark";
import { SiteFooter } from "@/components/footer/SiteFooter";
import { CollectionLogin } from "@/components/member/MyMenu";
import { defaultGrants } from "./grantFilters";
import { bySchedule, foldSeries, getStatus, indexCatalog, koreaMinute } from "@/app/support/catalog";
import type { Plaza as Data } from "@/lib/site/onair";
import { closedCards, directory, matches, noticeCard, relatedMentors, tabs, type Item, type Tab } from "./directory";
import { Here } from "./Here";
import { firmPath, firmTitle, menuName, noticePath, programPath, titled } from "./names";
import { useAllNotices, useCollections } from "./collections";
import Spotlight from "./Spotlight";
import { HeaderTools } from "./HeaderTools";
import People, { EventCrew, Profile } from "./People";
import { Shape, Icon, PosterSkin } from "./Art";
import s from "./plaza.module.css";

import { All, GrantBoard, GrantSummary, PlazaDock, PlazaIndex } from "./PlazaSections";
import { BoardFilters, ToolSearch } from "./BoardFilters";
import type { Tale } from "./talk-examples";
import { TalkWrite } from "./TalkWrite";
import { useTalk } from "./useTalk";
import { TalkBoard } from "./Talk";
import { boards, InvestorBoard, SupportSwitch, Switcher, type Board } from "./InvestorBoard";
import { SpaceBoard } from "./Spaces";
import type { First } from "./First";
import type { Firm } from "../support/investors/finder";
import { MySpace, isCorner } from "./My";
import { ProgramBoard } from "./Programs";
import { benefitOf } from "./benefits";
import c from "./sections.module.css";
import { useStagger } from "./useStagger";
import { useParallax } from "./useParallax";
import { usePhone, wide } from "./useSheet";
import type { Sheet } from "./MapStage";
import { Hosts } from "./GrantPane";
import { Moon, Dawn } from "@/components/ui/toggles/Marks";
import { EasterEgg } from "./EasterEgg";

const pageSize=12;
// 프로그램 탭 안의 선택지
const eventViews={home:"전체",live:"진행 중",upcoming:"예정",past:"지난 프로그램"} as const;
type EventView=keyof typeof eventViews;
const eventKeys=Object.keys(eventViews) as EventView[];

const noTales:Tale[]=[];
export default function Plaza({data,samples=noTales,first,other}:{data:Data;
  /** 주소로 열었지만 지금 목록에 없는 공고 (접수 예정 · 일정 확인 · 마감) */
  other?:Data["programs"][number];
  /** 주소로 바로 열었을 때 서버가 먼저 보낸 목록 */
  first?:First;
  /** 커뮤니티의 예시 글. 공개된 사이트에는 넣지 않는다 */
  samples?:Tale[]}) {
  const params=useSearchParams();
  const selected=params.get("tab")??"home";
  const tab=Object.hasOwn(tabs,selected)?selected as Tab:"home";
  const group=params.get("group")??"home";
  const board:Board=tab==="support"&&boards.find(b=>b[0]===group)?.[0]||"home", listed=board==="home";
  const [previewEvent,setPreviewEvent]=useState<EventView>("home");
  const [conditions,changeGrants]=useState(defaultGrants);
  const home=tab==="home", mine=isCorner(tab);
  // 공고 목록은 처음 볼 때 놓고, 투자사나 창업 공간을 오가도 찾던 조건이 남게 그대로 둔다
  const [kept,keep]=useState(listed);
  if(tab==="support"&&listed&&!kept) keep(true);

  const [minute,setMinute]=useState(data.minute);
  const [limit,setLimit]=useState(pageSize);
  const [detail,setDetail]=useState<Item>();
  const dialog=useRef<HTMLDialogElement>(null);
  const root=useRef<HTMLDivElement>(null);
  /** 프로그램과 멘토의 검색어. 지원사업과 커뮤니티는 그 화면이 스스로 안다 */
  const [sought,seek]=useState({tab:"home" as Tab,words:""}), words=sought.tab===tab?sought.words:"";
  useStagger(root,"main article");
  useParallax(root);
  const {member,liked,schedule,recorded,toggle,ready,busy,refresh,error,importLocal,localCount,loginRequired,setLoginRequired}=useCollections(false,mine);
  const talk=useTalk({samples,on:home||mine||tab==="talk",own:mine,who:member?.role??""}), {tales,find}=talk;
  // 커뮤니티를 나오면 찾던 말은 지운다
  useEffect(()=>{ if(tab!=="talk") find(""); },[find,tab]);
  // 글쓰기 창. 새 글은 닫아도 쓰던 것이 남고, 올릴 때마다 새 창으로 바꾼다
  const [draft,setDraft]=useState<{open:boolean;board:number;tale?:Tale;turn:number}>({open:false,board:-1,turn:0});
  function allowed(){
    if(member!==null) return true;
    setLoginRequired(true);
    return false;
  }
  function compose(board:number,tale?:Tale){
    if(allowed()) setDraft(d=>({open:true,board,tale,turn:d.turn}));
  }
  const lists=useMemo(()=>directory(data,minute),[data,minute]);
  const noticeId=params.get("notice")??undefined, asked=tab==="support"&&listed&&noticeId?"support:"+noticeId:undefined;
  const current=lists.support.find(i=>i.id===asked), known=asked&&other&&"support:"+other.id===asked?other:undefined;
  const {extra,failed:unread}=useAllNotices((!!member&&mine)||(!!asked&&!current&&!known)||(tab==="support"&&conditions.past));
  // 지금 목록에 없는 공고는 그 공고만 목록 맨 위에 펼친다. 목록과 건수는 그대로 둔다
  const past=useMemo(()=>extra&&conditions.past?closedCards(extra,minute):undefined,[extra,conditions.past,minute]);
  const apart=known??(current?undefined:extra?.find(p=>"support:"+p.id===asked));
  const chosen=useMemo(()=>current??(apart&&noticeCard(apart,minute)),[current,apart,minute]);
  const searchable=useMemo(()=>{
    if(!extra) return lists.all;
    const listedIds=new Set(lists.support.map(i=>i.notice!.id));
    return [...lists.all,...extra.filter(p=>!listedIds.has(p.id)).map(p=>noticeCard(p,minute))];
  },[extra,lists,minute]);
  // 휴대폰: 맨 위 머리줄(로고·문구)은 내려 읽을 때 숨고, 위로 올리면 다시 나온다.
  const [headerHidden,setHeaderHidden]=useState(false);
  useEffect(()=>{
    const phone=window.matchMedia("(max-width:700px)");
    let last=window.scrollY;
    const onScroll=()=>{
      const y=window.scrollY;
      if(Math.abs(y-last)<8) return;
      setHeaderHidden(phone.matches&&y>last&&y>90);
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

  function navigate(next:Tab,filter="home"){
    const url=new URL("/",location.origin);
    if(next!=="home") url.searchParams.set("tab",next);
    if(filter!=="home") url.searchParams.set("group",filter);
    if(next===tab && next==="event") history.replaceState(null,"",url);
    else history.pushState(null,"",url);
    setLimit(pageSize);
    if(next!==tab) seek({tab:next,words:""});
    if((filter==="home"&&group==="home")||next!==tab) window.scrollTo({top:0,behavior:"instant"});
  }

  /** 커뮤니티 글마다 주소가 있다. 닫을 때는 연 자리로 돌아간다 */
  const post=params.get("post")??undefined;
  const opened=useRef(false);
  function openPost(id?:string){
    const url=new URL("/?tab=talk",location.origin);
    if(id) {
      url.searchParams.set("post",id);
      if(tab==="talk"&&post) history.replaceState(null,"",url);
      else { history.pushState(null,"",url); opened.current=true; }
      if(tab!=="talk") window.scrollTo({top:0,behavior:"instant"});
    } else if(opened.current&&id===undefined&&!wide()) { opened.current=false; history.back(); }
    else { opened.current=false; history.replaceState(null,"",url); }
  }
  /** 펼친 공고도 주소에 남는다. 접고 펼치는 것은 방문 기록을 늘리지 않는다 */
  // 휴대폰에서는 판이 화면을 채우므로 뒤로 가기로도 닫힌다
  const noticePushed=useRef(false);
  useEffect(()=>{ if(!noticeId) noticePushed.current=false; },[noticeId]);
  function openNotice(id?:string){
    if(phone&&id&&!noticeId){ noticePushed.current=true; history.pushState(null,"","/?tab=support&notice="+id); return; }
    if(phone&&!id&&noticePushed.current){ noticePushed.current=false; history.back(); return; }
    history.replaceState(null,"","/?tab=support"+(id?"&notice="+id:""));
  }
  // 지도의 별은 분이 바뀌어도 그대로 둔다
  const stars=useMemo(()=>bySchedule(indexCatalog(foldSeries(data.programs.map(p=>({...p,status:getStatus(p,data.minute)})))),data.minute),[data]);

  /** 프로그램도 저마다 주소가 있다. 닫으면 연 자리로 돌아간다 */
  const programKey=params.get("program"), program=tab==="event"&&programKey?[...lists.events,...lists.past].find(i=>i.event!.key===programKey):undefined;
  const programOpened=useRef(false);
  /** 펼친 투자사도 주소에 남는다 */
  const firmId=board==="investors"?params.get("firm")??undefined:undefined, [firmName,nameFirm]=useState<string>();
  function openFirm(firm?:Firm){
    nameFirm(firm?.name);
    if(firmId!==(firm&&String(firm.id))) history.replaceState(null,"",firm?firmPath(firm.id):"/?tab=support&group=investors");
  }
  // 메뉴를 옮기면 브라우저 탭의 이름도 바꾼다. 커뮤니티 글은 글을 여는 화면이 이름을 안다
  const told=tab==="talk"&&post?tales.find(x=>x.id===post)?.title:firmId?firmName&&firmTitle(firmName):(chosen??program)?.title;
  useEffect(()=>{ if(told||!(tab==="talk"&&post)&&!firmId) document.title=titled(told??menuName(tab,board)??(home?undefined:tabs[tab])); },[tab,home,board,post,firmId,told]);
  function openProgram(key?:string){
    if(key){
      const url="/?tab=event&program="+encodeURIComponent(key);
      if(program) { history.replaceState(null,"",url); return; }
      history.pushState(null,"",url);
      programOpened.current=true;
    } else if(programOpened.current) { programOpened.current=false; history.back(); }
    else history.replaceState(null,"","/?tab=event");
  }

  function open(item:Item){
    if(item.event) { openProgram(item.event.key); return; }
    setDetail(item);
    dialog.current?.showModal();
    if(dialog.current) dialog.current.scrollTop=0;
  }
  useViewed(chosen?.id??(detail?.notice?detail.id:undefined));
  useLoginView("plaza", {conditions,limit,previewEvent,sought,detailId:detail?.id}, saved=>{
    changeGrants({...defaultGrants,...saved.conditions});
    setPreviewEvent(saved.previewEvent);
    setLimit(saved.limit);
    if (saved.sought) seek(saved.sought);
    const item=searchable.find(row=>row.id===saved.detailId);
    if (item) open(item);
  });
  function heart(item:Pick<Item,"id"|"title"|"notice">){
    const on=liked.includes(item.id);
    return <button className={s.heart} data-fx="star" disabled={!ready||busy} aria-label={item.title+(on?" 관심 해제":" 관심 저장")} aria-pressed={on}
      onClick={()=>toggle(item.id)}>
      <Icon name="heart" size={19} filled={on}/>
    </button>;
  }

  /** 프로그램에서 찾는 말 */
  const wordsOf=(i:Item)=>[i.title,i.date,i.place,i.kind,i.body,
        i.event?.mentors.map(slug=>data.mentors.find(m=>m.slug===slug)?.name).join(" ")].join(" ");
  const mentorsOf=(q:string)=>data.mentors.filter(m=>matches([m.name,m.title,...m.tags,"멘토링"].join(" "),q));
  const crew=tab==="mentor"&&words?mentorsOf(words):data.mentors;
  const showCrew=tab==="mentor"||home&&!!crew.length;
  const sift=(list:Item[])=>tab==="event"&&words?list.filter(i=>matches(wordsOf(i),words)):list;
  const eventList=sift(lists.events), pastList=sift(lists.past);
  const view=home?previewEvent:eventKeys.find(v=>v===group)??"home";
  // 프로그램: 진행 중(멘토링 접수 포함) → 예정 → 지난 프로그램 (교육 자료는 넣지 않는다)
  const running=(i:Item)=>!!i.event?.tickets?.open||i.event?.state==="live";
  const eventsByView={
    home:[...eventList,...pastList],
    live:eventList.filter(running),
    upcoming:eventList.filter(i=>!running(i)),
    past:pastList,
  };
  const [slot,setSlot]=useState<HTMLElement|null>(null);
  // 휴대폰의 지원사업·투자사는 지도가 화면을 채운다. 서버가 그린 화면은 크기를 알 때까지 감춰 둔다
  const phone=usePhone(), mapped=tab==="support";
  const [sheet,setSheet]=useState<Sheet>("peek");
  const swap={board,change:(next:Board)=>navigate("support",next)};
  const stage=phone?{sheet,setSheet,switcher:<Switcher {...swap}/>}:undefined;
  const programTitle=<BoardFilters art="galaxy" title="프로그램" en="PROGRAMS" label="진행 상태" unit="건" value={view}
    all={home&&<All tab="event" navigate={navigate}/>}
    options={eventKeys.map(id=>({id,label:eventViews[id],count:eventsByView[id].length}))}
    onChange={id=>home?setPreviewEvent(id):navigate("event",id)}
    find={!home&&<ToolSearch label="프로그램 검색" placeholder="프로그램·장소·멘토 검색" value={words} onChange={text=>{seek({tab,words:text});setLimit(pageSize);}}/>}/>;
  const items:Item[]=mine?[]:(()=>{
    switch(tab){
      case "home":
      case "event": return eventsByView[view];
      case "talk":
      case "mentor": return [];
      default: return lists[tab];
    }
  })();
  const shown=limit;
  const visible=items.slice(0,home?4:shown);
  // 한 줄에 행사와 다른 프로그램이 섞여도 이미지와 제목의 시작선을 맞춘다.
  const posterRows=new Set(visible.flatMap((item,index)=>item.event?[Math.floor(index/4)]:[]));
  const more=items.length>shown&&<button className={s.more} onClick={()=>setLimit(v=>v+pageSize)}>
    더 보기<Icon name="next" size={16}/></button>;
  const people=showCrew&&<People key={tab} data={data} people={crew}
        all={home?<All tab="mentor" navigate={navigate}/>:null}
        find={!home&&<ToolSearch label="멘토 검색" placeholder="이름·분야 검색" value={words} onChange={text=>seek({tab,words:text})}/>} corner={m=>heart({id:"mentor:"+m.slug,title:m.name+" 멘토"})}/>;
  const grid=tab!=="support"&&<div key={view} className={home?s.grid+" "+c.rail:s.grid} data-programs={tab==="event"||undefined}>
          {visible.map((i,index)=><article key={i.id} className={s.card}
            data-portrait={posterRows.has(Math.floor(index/4)) || undefined}>
            <Here className={s.cardBody} href={i.notice?noticePath(i.notice.id):i.event?programPath(i.event):i.href} act={()=>open(i)}>
              <div className={s.photo} data-poster={!!i.event?.poster} data-notice={!!i.notice}
                style={i.event&&!i.event.poster?undefined:{backgroundImage:i.notice?noticeBackground(i.notice.id):`url("${i.photo}")`}}>
                {i.event&&!i.event.poster&&<PosterSkin event={i.event}/>}
                {i.shape&&<Shape id={i.shape}/>}
                <span>{i.notice?benefitOf(i.notice).label:i.kind}</span>
                {i.notice&&<b>{i.notice.district||i.notice.region}<em>{i.notice.agency||i.notice.host}</em></b>}
              </div>
              <h3>{i.event ? <Parts text={i.title}/> : i.title}</h3>
              {i.notice?.highlights && <span className={c.compactOffer}>{[...i.notice.highlights.items, ...i.notice.highlights.terms].join(" · ")}</span>}
              <p><span>{i.event ? i.date.replace(/\. (?=[\d(])/g, ".\u00a0") : i.date}</span>{i.place&&<><i/><span>{i.place}</span></>}{(i.event||i.notice)&&<><i/><Views item={i.id}/></>}</p>
            </Here>
            {i.event&&<EventCrew slugs={i.event.mentors} mentors={data.mentors}/>}
            {heart(i)}
          </article>)}
        </div>;
  /** 내 일정에 담기와 참석 기록 */
  function marks(detail:Item){
    const dated=detail.notice ? !!detail.notice.end && detail.notice.end >= minute : !!dateOf(detail);
    const scheduled=schedule.includes(detail.id), marked=recorded.includes(detail.id);
    const canRecord=detail.notice || (detail.event && detail.event.state!=="upcoming");
    return {
      date:(dated||scheduled)&&<button className={s.saveDate} disabled={!ready||busy} onClick={()=>toggle(detail.id,"schedule")}>
        <Moon full={!!scheduled}/>{scheduled?"내 일정에서 빼기":"내 일정에 담기"}
      </button>,
      record:member&&(canRecord||marked)&&<button disabled={!ready||busy} aria-pressed={marked} onClick={()=>toggle(detail.id,"recorded")}>
        <Icon name="check" size={17}/>
        {marked?"내 활동에서 기록 삭제":detail.notice?"이미 신청한 사업으로 기록":"참석한 행사로 기록"}
      </button>,
    };
  }
  /** 공고, 프로그램 상세. 지원사업 목록에서 펼칠 때는 카드에 이미 있는 제목과 하트를 뺀다 */
  function reading(detail:Item,inside=false){
    const related=relatedMentors(data,detail), {date,record}=marks(detail);
    return <>{!inside&&<><p className={s.eyebrow}>{detail.kind}</p>
          <h2>{detail.title}</h2>
          <p className={s.when}>{detail.event?.when??detail.date} {detail.place}{detail.notice&&<><i/><Views item={detail.id}/></>}</p></>}
          {detail.notice?<><div className={c.benefit}>
            <GrantSummary notice={detail.notice}/>
            <details open={!detail.notice.highlights}>
              <summary>공고의 지원 내용<Dawn size={24}/></summary>
              <p>{detail.notice.benefit?.split("| 개요:")[0].replace(/\s+\/\s+-\s+/g,"\n· ")||detail.notice.form}</p>
              {detail.notice.highlights && <p>지원 대상　{detail.notice.target || "공고문에서 확인하세요."}</p>}
            </details>
          </div><Hosts notice={detail.notice}/>
            {getStatus(detail.notice,minute)==="수시 공고" && <p>모집 여부 · 잔여 예산은 주관 기관 확인</p>}</>:<p>{detail.body}</p>}
          {detail.event?.tickets?.open&&<Link className={s.request} href={detail.href+"#request"}>
            멘토링 요청하기 · {detail.event.tickets.left!==null&&detail.event.tickets.left+"장 남음 · "}{detail.event.tickets.until} 마감<Orb small />
          </Link>}
          <div className={s.actions}>{!inside&&heart(detail)}
            {detail.notice?.url.startsWith("http")?<a className={s.cta} href={detail.notice.url} target="_blank" rel="noopener noreferrer">{/^https?:\/\/[^/]+\/?$/.test(detail.notice.url)?"기관 홈페이지":"공고 원문"}<Orb/></a>:
            detail.event?.external?<a className={s.cta} href={detail.href} target="_blank" rel="noopener noreferrer">{detail.action}<Orb /></a>:
            <Link className={s.cta} href={detail.href}>{detail.action}<Orb/></Link>}
          </div>
          {date}
          {record&&<div className={c.record}>{record}</div>}
          {error&&<p role="alert">{error}</p>}
          {!!related.length&&detail.id!=="crew"&&<div className={s.related}>
            <strong>{detail.event?"참여 멘토·연사":"온에어플래닛 멘토"}</strong>
            {related.map(m=><Profile key={m.slug} m={m}/>)}
          </div>}
    </>;
  }
  return <div className={s.plaza} ref={root} data-stage={mapped||undefined} data-wait={!!program||undefined} data-known={phone!==undefined||undefined}>
    <header className={s.header} data-hide={headerHidden||undefined}>
      <div className={s.width}>
        <div className={s.top}>
          <Link href="/" aria-label="온에어플래닛 홈" onClick={e=>{
            if(e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey) return;
            e.preventDefault();
            navigate("home");
            window.scrollTo({top:0,behavior:"instant"});
          }}><BrandLogo className={s.logo}/></Link>
          <p className={s.creed}><span className={c.srOnly}>온에어플래닛</span><span>창업자의 아이디어가</span> <span><b>ON AIR</b> 할 때까지</span></p>
          <HeaderTools member={member} mine={mine} go={()=>navigate("calendar")} hidden={headerHidden}/>
        </div>
      </div>
    </header>
    <PlazaIndex tab={tab} navigate={navigate}/>
    <main className={s.width}>
      {!home&&<h1 className={c.srOnly}>{(chosen??program)?.title??(tab==="support"?boards.find(b=>b[0]===board)![1]:tabs[tab])}</h1>}
      {error&&<button role="alert" className={s.request} onClick={refresh}>{error} 다시 시도</button>}
      {home?<div className={c.square}>
        <Spotlight event={eventList[0]} count={lists.support.length} mentors={data.mentors.length}/>
        <section className={s.block} id="grants">
          <GrantBoard conditions={conditions} change={changeGrants} items={lists.support} minute={minute} open={open} heart={heart}
            navigate={navigate}/>
        </section>
        <section className={s.block} id="live">
          {programTitle}
          {visible.length?grid:<p role="status" className={c.none}>해당하는 프로그램이 없습니다.</p>}
        </section>
        <section className={s.block} id="talk">
          <TalkBoard talk={talk} compose={compose} allowed={allowed} go={openPost} navigate={navigate}/>
        </section>
        {people}
      </div>:<>
      {/* 멘토 탭은 멘토 목록만: 멘토링을 받는 프로그램은 프로그램 탭에 있다. */}
      {tab==="talk"&&<section className={s.block} id="talk"><TalkBoard key={draft.turn} talk={talk} compose={compose} allowed={allowed} post={post} go={openPost}/></section>}
      {mine&&<section className={s.block} id="my"><MySpace corner={tab} member={member} navigate={navigate} version={busy?"saving":[liked,schedule,recorded].join("|")}
        find={id=>searchable.find(i=>i.id===id)} photo={slug=>data.mentors.find(m=>m.slug===slug)?.photo} read={item=>reading(item,true)}
        heart={heart} drop={id=>toggle(id,"schedule")} talk={talk} compose={compose} allowed={allowed}
        carry={member&&localCount>0&&<div className={s.links}><button disabled={busy} onClick={importLocal}>이 기기에 저장한 {localCount}개 가져오기</button></div>}/></section>}
      {!mine&&tab!=="mentor"&&tab!=="talk"&&<section className={s.block} id="live">
        {tab==="support"?!phone&&<SupportSwitch {...swap} find={setSlot}/>
        :programTitle}
        {tab==="support"?<>
          {kept&&<div hidden={!listed}><GrantBoard conditions={conditions} change={changeGrants} items={lists.support} minute={minute} open={open} heart={heart}
            space={{find:listed?slot:null,catalog:stars,past,unread,chosen,go:openNotice,read:item=>reading(item,true),stage}}/></div>}
          <InvestorBoard active={board==="investors"} find={slot} heart={heart} stage={stage} first={first?.investors?.list} go={openFirm}
            asked={{firm:firmId,kind:params.get("kind")??undefined,region:params.get("region")??undefined}}/>
          <SpaceBoard active={board==="spaces"} find={slot} region={params.get("region")??""} stage={stage} first={first?.spaces}/>
        </>:
          tab==="event"?<ProgramBoard items={program&&!items.includes(program)?[program,...items]:items} chosen={program} grid={grid} go={openProgram} heart={heart}
            marks={i=>{const {date,record}=marks(i); return <>{date}{record}</>;}} read={i=>reading(i,true)}/>:grid}
        {tab!=="support"&&!program&&more&&<div className={s.load}>{more}</div>}
        {tab!=="support"&&!items.length&&<div className={s.empty}>
          <p role="status">{words?"조건에 맞는":"해당하는"} 프로그램이 없습니다.</p>
          {!words&&<button className={s.cta} onClick={()=>navigate("home")}>광장 둘러보기<Orb/></button>}
        </div>}
      </section>}
      {people}
      </>}
    </main>
    {home&&<SiteFooter/>}
    <PlazaDock className={s.dock} tab={tab} navigate={navigate}/>
    <EasterEgg root={root}/>
    <TalkWrite key={draft.tale?draft.tale.id:"new"+draft.turn} open={draft.open} board={draft.board} tale={draft.tale} talk={talk}
      close={()=>setDraft(d=>({...d,open:false}))} done={id=>{
        const fresh=!draft.tale;
        setDraft(d=>({open:false,board:-1,turn:d.turn+(fresh?1:0)}));
        if(fresh) openPost(id);
      }}/>
    {loginRequired&&<CollectionLogin onClose={()=>setLoginRequired(false)}/>}
    <dialog ref={dialog} onClose={()=>setDetail(undefined)} className={s.modal} aria-label={detail?.title} onClick={e=>{
      if(e.target===dialog.current||(e.target as HTMLElement).closest("a"))dialog.current?.close();
    }}>
      <div>
        <button className={s.close} aria-label="닫기" onClick={()=>dialog.current?.close()}><Icon name="close"/></button>
        {detail&&reading(detail)}
      </div>
    </dialog>
  </div>;
}

/** "앞 · 뒤" 제목. 줄이 바뀌면 가운뎃점은 앞줄 끝에 매달려 글자 자리를 차지하지 않고, 끝의 한 글자는 앞말과 떨어지지 않는다 */
function Parts({text}:{text:string}) {
  return text.split(" · ").map((part,i)=><Fragment key={i}>{i>0&&<><span className={s.dot}>{"\u00a0·"}</span><span className={s.gap}> </span></>}{part.replace(/ (\S)$/,"\u00a0$1")}</Fragment>);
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
