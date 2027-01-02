import { bySchedule, getStatus, indexCatalog, openUntil, openWord } from "../support/catalog";
import { Here } from "./Here";
import { noticePath } from "./names";
import { Views } from "@/components/Views";
import { Orb } from "@/components/ui/Orb";
import { Horizon, Saturn, Sunrise } from "@/components/ui/toggles/Marks";
import t from "@/components/ui/toggles/toggles.module.css";
import { useLoginView } from "@/components/member/LoginLink";
import { createPortal } from "react-dom";
import Link from "next/link";
import { Fragment, useMemo, useRef, useState, type ReactNode } from "react";
import { HoloTitle } from "./HoloTitle";
import { Icon } from "./Art";
import { GrantRow } from "./GrantRow";
import { useHeld } from "./Row";
import { GrantBar, OriginTabs, Shield, Sources } from "./Origins";
import type { Origin } from "./origin-list";
import { BoardFilters } from "./BoardFilters";
import { MapSearch } from "./MapSearch";
import { OrgCard, OrgList, OrgsButton } from "./OrgCard";
import { useAtlas } from "./useAtlas";
import type { Institution } from "../support/institutions/institutions";
import g from "./grants.module.css";
import w from "./rows.module.css";
import type { Entry } from "../support/catalog";
import { defaultGrants, grantOrder, grantRows, grantPreview, pastOrder, filterGrants, regionFirst } from "./grantFilters";
import { benefits, deadlineLabel, EMPTY, symbols, targetLine } from "./benefits";
import { gainLine } from "@/lib/support/gain";
import { whoOf, type Item, type Tab } from "./directory";
import { destinations } from "./destinations";
import s from "./plaza.module.css";
import c from "./sections.module.css";

/** 마우스가 닿은 카드의 은하수만 흐르게 한다. 닿은 적 없는 카드에는 애니메이션을 만들지 않아 가볍다. */
function flow(event: React.PointerEvent) {
  if (event.pointerType === "mouse") (event.target as Element).closest("article")?.setAttribute("data-flow", "");
}

type Cards = { items: Item[]; heart: (item: Item) => ReactNode; preview?: boolean };

type Destination = (typeof destinations)[number]["tab"];
type Navigate = (tab: Tab) => void;

function pageLink(page: Tab, navigate: Navigate) {
  return { href: page === "home" ? "/" : "/?tab=" + page, act: () => navigate(page) };
}

export function All({tab, navigate}: {tab: Destination; navigate: Navigate}) {
  const title = destinations.find(d=>d.tab===tab)?.title;
  return <Here className={c.viewAll} aria-label={title+" 전체 보기"} {...pageLink(tab,navigate)}>
    전체 보기<Orb small />
  </Here>;
}

/** 섹션 제목 줄 오른쪽 끝에서 전체 화면으로 가는 링크. 목록을 여는 다른 제목의 토글과 같은 모양이다. */
export function TitleLink({tab, navigate, name, count}: {tab: Destination; navigate: Navigate; name: string; count: string}) {
  const title = destinations.find(d=>d.tab===tab)?.title;
  return <div className={c.menuWrap+" "+t.art} data-art="brain">
    <Here className={c.menuToggle} aria-label={title+" 전체 보기"} {...pageLink(tab,navigate)}>
      <span className={c.menuName}>{name}</span>
      <span className={c.menuSel}>전체 <b>{count}</b></span>
      <Saturn/>
    </Here>
  </div>;
}

/** 광장 메뉴: 메뉴 이름만 (건수 같은 아랫줄 설명 없이). 광장 첫 화면은 로고가, 전체 검색은 첫 화면이, MY는 머리줄의 설정이 맡는다. */
export function PlazaIndex({tab, navigate}: { tab: Tab; navigate: (tab: Tab) => void }) {
  return <div className={c.menuBar}>
    <nav className={s.width + " " + c.index} aria-label="광장 메뉴">
      {destinations.map(d => (
        <Here key={d.tab} data-tab={d.tab} aria-current={tab===d.tab?"page":undefined} {...pageLink(d.tab,navigate)}>
          <Icon name={d.icon} size={21}/>
          <span>{d.title}</span>
          <Horizon/>
        </Here>
      ))}
    </nav>
  </div>;
}

/** 휴대폰 아래 탭: 네 섹션 (광장 첫 화면은 로고, MY는 설정). */
export function PlazaDock({tab, navigate, className}: {
  tab: Tab; navigate: (tab: Tab) => void; className: string;
}) {
  return <nav className={className} aria-label="광장 섹션">
    {destinations.map(d => <button key={d.tab} data-tab={d.tab} aria-pressed={tab===d.tab} onClick={()=>navigate(d.tab)}>
      <Icon name={d.icon}/>{d.short}
    </button>)}
  </nav>;
}

export function GrantSummary({notice, fallback}: {notice: NonNullable<Item["notice"]>; fallback?: string}) {
  const summary = notice.highlights;
  if (!summary && !fallback) return null;
  const eligibility = summary?.eligibility?.join(" · ") || notice.target?.replace(/\s+\/\s+-?\s*/g, " · ");
  const contribution = summary?.contribution?.join(" · ");
  const terms = summary?.terms ?? [];
  return <div className={c.offer}>
    {!!summary?.items.length ? <>
      <b>주요 지원</b>
      <span className={c.offerItems}>{summary.items.map(item=><span key={item}>{item}</span>)}</span>
    </> : !terms.length && <><b>주요 지원</b><p>{summary?.ai ? notice.form : fallback}</p></>}
    {!!terms.length && <span className={c.terms}>
      {terms.map(term=><span key={term} data-value={/\d\s*(?:%|[천백만억]*\s*원)/.test(term)}>{term.replace(/([만억]) 원/g, "$1\u00a0원")}</span>)}
    </span>}
    {contribution && <><b>자부담</b><span className={c.share}>{contribution.replace(/^자부담(?:금)?\s*[:：]?\s*(?=\d|없음|면제)/, "")}</span></>}
    {eligibility && <><b>신청 자격</b><span className={c.eligible}>{eligibility}</span></>}
    {!!summary?.evidence?.length && <><b>공고문</b><span className={c.sources}>
      {summary.evidence.map(e=><a key={e.hash+e.page} target="_blank" rel="noopener noreferrer"
        href={`/support/evidence?notice=${notice.id}&file=${e.hash}&page=${e.page}`}
        title={e.file} aria-label={`공고문 ${e.file} ${e.page}쪽 보기 (새 창)`}>
        {e.file.split(".").pop()?.toUpperCase()} {e.page}쪽 ↗
      </a>)}
    </span></>}
    {summary?.ai && <span className={c.aiNote}>AI 요약 · 세부 조건은 공고문 확인</span>}
  </div>;
}

export function GrantBoard({items, minute, open, heart, navigate, conditions:kept, change, space}: Cards & {
  minute:string; open:(item:Item)=>void;
  /** 광장 미리 보기일 때만: 제목 줄에서 전체 화면으로 간다 */
  navigate?:Navigate;
  conditions:typeof defaultGrants; change:(next:typeof defaultGrants)=>void;
  /** 지원사업 화면일 때만: 타이틀 줄의 검색 자리와 그 자리에서 펼치는 공고 */
  space?:{find:HTMLElement|null; catalog:Entry[]; /** 마감된 공고 (고른 뒤에 받아 온다) */ past?:Item[]; unread?:boolean; chosen?:Item; go:(id?:string)=>void; read:(item:Item)=>ReactNode};
}) {
  const preview=!!navigate;
  const pageSize=preview?4:12;
  const [limit, setLimit]=useState(pageSize);
  const [query, search]=useState("");
  useLoginView("grants",{query,limit},saved=>{
    search(saved.query);
    setLimit(saved.limit);
  });
  const past=!!space&&kept.past, closed=space?.past;
  const rows=useMemo(()=>grantRows(past?closed??[]:items,minute),[past,closed,items,minute]);
  // 검색에서 고른 기관: 고르기를 잠시 비우고 그 기관의 공고만 본다. 닫으면 고르던 자리로 돌아온다
  const [org,setOrg]=useState<Institution>(), [many,setMany]=useState(false);
  // 지역을 고르면 그곳에서 신청할 수 있는 전국 공고도 함께 센다
  const conditions=useMemo(()=>({...(org?{...defaultGrants,past:kept.past}:kept),nation:true}),[org,kept]);
  const spot=kept.region!=="all"&&(kept.district||kept.region==="세종")?{region:kept.region as string,district:kept.district}:undefined;
  const atlas=useAtlas(!!space&&(!!org||!!spot));
  const live=space?.catalog;
  const catalog=useMemo(()=>past?bySchedule(indexCatalog((closed??[]).map(i=>i.notice!)),minute):live,[past,closed,live,minute]);
  const work=useMemo(()=>org&&atlas&&catalog?atlas.workOf(org,catalog):undefined,[org,atlas,catalog]);
  const there=useMemo(()=>atlas&&spot?atlas.orgsIn(atlas.list,spot):[],[atlas,spot?.region,spot?.district]); // eslint-disable-line react-hooks/exhaustive-deps
  function leave() { setMany(false); if(org) { setOrg(undefined); search(""); } }
  /** 검색으로 찾았으면 고르던 지역은 비운다. 다른 지역에 남아 다음 검색을 가리지 않게 */
  function toOrg(next:Institution,searched=false) {
    if(searched&&kept.region!=="all") change({...kept,region:"all",district:"",nation:false});
    setMany(false); setOrg(next); search(atlas?.plainName(next)??next.name); setLimit(pageSize);
    if(chosen) space?.go();
  }
  function toPlace({region,district}:{region:string;district:string}) {
    setMany(false); setOrg(undefined); search(""); setLimit(pageSize);
    change({...kept,region:region as typeof kept.region,district,nation:false});
    if(chosen) space?.go();
  }
  function type(text:string) { setMany(false); setOrg(undefined); search(text); setLimit(pageSize); if(chosen) space?.go(); }
  const {filtered,benefitOptions,audienceOptions,regionOptions,rollingCount,active,originCounts}=useMemo(()=>filterGrants(rows,conditions,query,work),[rows,conditions,query,work]);
  const region=conditions.region;
  const due=useMemo(()=>preview?undefined:regionFirst(past?pastOrder(filtered):grantOrder(filtered),region),[preview,past,filtered,region]);
  const asked=space?.chosen, chosen=asked?.id;
  // 주소나 투자사, MY에서 연 공고 가운데 지금 신청할 수 없는 것: 목록과 건수에 넣지 않고 맨 위에 따로 보인다
  const apart=useMemo(()=>asked&&!rows.some(r=>r.item.id===asked.id)?grantRows([asked],minute)[0]:undefined,[asked,rows,minute]);
  // 주소로 연 공고도 목록에 보이게 한다
  const ordered=space&&due;
  const shown=ordered?ordered.filter((r,i)=>i<limit||r.item.id===chosen):!active?grantPreview(filtered,limit):regionFirst(filtered,region).slice(0,limit);
  function update(next:Partial<typeof defaultGrants>) {
    leave();
    change({...conditions,...next});
    setLimit(pageSize);
    // 옆으로 넘기던 중에 조건을 바꾸면 첫 공고부터 보인다
    rail.current?.scrollTo({left:0,behavior:"instant"});
    if(chosen) space?.go();
  }
  const body=useRef<HTMLDivElement>(null), rail=useRef<HTMLDivElement>(null);
  const hold=useHeld(body,chosen,!!space);
  // 차례가 바뀌면 목록을 처음부터 보인다
  function rise() { if(body.current&&body.current.getBoundingClientRect().top<0) body.current.scrollIntoView({behavior:"instant"}); }
  function fold(id:string,card:HTMLElement) {
    hold(id,card);
    space?.go(chosen===id?undefined:id.slice(8));
  }
  const leftOf=(r:(typeof filtered)[number])=>{
    const p=r.item.notice!, word=openWord(p);
    if (past||r===apart) {
      const status=getStatus(p,minute), day=(v:string)=>Number(v.slice(4,6))+"."+Number(v.slice(6,8));
      if (status==="마감") return p.end?"마감 · "+p.end.slice(0,4)+"."+day(p.end):status;
      if (status==="접수 예정") return p.start?status+" · "+day(p.start)+"부터":status;
      if (status==="일정 확인") return status;
    }
    if (((p.semas && !p.semas.application) || (p.kocca && !p.kocca.time)) && p.end?.slice(0, 8) === minute.slice(0, 8)) return "오늘 마감 · 시간 확인";
    return word&&!r.undated?openUntil(word,p.end!,minute):r.undated?(/상\s*시/.test(p.period)?"상시":/수\s*시/.test(p.period)?"수시":"연중"):deadlineLabel(p.end,minute);
  };
  const typeOf=(r:(typeof filtered)[number])=>conditions.benefit==="all"?r.type:conditions.benefit;
  const getOf=({item:{notice:p},detail,label}:(typeof filtered)[number])=>p!.official&&p!.highlights&&!p!.highlights.ai?gainLine(p!.highlights,label):p!.highlights?.terms[0]||p!.highlights?.items.join(" · ")||(detail===EMPTY&&targetLine(p!)||detail);
  const wait=past&&!closed&&(space.unread?"마감된 공고를 불러오지 못했습니다.":"마감된 공고를 불러옵니다.");
  function toOrigin(origin:Origin|"all") { update({origin}); rise(); }
  function clear() { search(""); change(defaultGrants); leave(); setLimit(pageSize); if(chosen) space?.go(); }
  const tools=space?<>
    {space.find && createPortal(<MapSearch value={query} onChange={type} toPlace={p=>{toPlace(p);rise();}} toOrg={o=>{toOrg(o,true);rise();}}/>,space.find)}
    <GrantBar head={<>
      <strong role="status" className={org?undefined:c.srOnly}>{past?"마감된 공고":"공고"} {filtered.length}건</strong>
      {!org&&<Shield/>}
      {!org&&<OriginTabs bare options={originCounts} value={conditions.origin} onChange={toOrigin}/>}
    </>}>
      <BoardFilters art="brain" slim label="지역" unit="건" options={regionOptions} value={conditions.region} onChange={region=>update({region,district:""})}/>
      <BoardFilters art="brain" slim label="지원혜택" short="혜택" unit="건" options={benefitOptions} value={conditions.benefit} onChange={benefit=>update({benefit})}/>
      <BoardFilters art="brain" slim label="지원대상" short="대상" unit="건" options={audienceOptions} value={conditions.audience} onChange={audience=>update({audience})}/>
      {!past&&<button type="button" aria-pressed={conditions.rolling} aria-label={`상시·수시만 ${rollingCount}건`} onClick={()=>update({rolling:!conditions.rolling})}>상시·수시</button>}
      <button type="button" data-past aria-pressed={past} aria-label="마감된 공고 보기" onClick={()=>update({past:!past,rolling:false})}>마감</button>
      {(!!org||!!query||conditions.region!=="all"||conditions.benefit!=="all"||conditions.audience!=="all"||conditions.rolling)&&<button type="button" aria-label="초기화" title="초기화" onClick={clear}><Icon name="close" size={16}/></button>}
    </GrantBar>
  </>:<>
    <div className={c.grantTools}>
      <div className={c.grantPickers}>
        <BoardFilters art="brain" paired label="지역" unit="건" options={regionOptions} value={conditions.region}
          onChange={region=>update({region,district:""})}/>
        <BoardFilters art="brain" paired label="지원혜택" unit="건" options={benefitOptions} value={conditions.benefit}
          onChange={benefit=>update({benefit})}/>
        <BoardFilters art="brain" paired label="지원대상" unit="건" options={audienceOptions} value={conditions.audience}
          onChange={audience=>update({audience})}/>
      </div>
    </div>
    <div className={c.grantStatus}>
      <strong role="status">공고 {filtered.length}건</strong>
      <button type="button" aria-pressed={conditions.rolling} onClick={()=>update({rolling:!conditions.rolling})}>
        <Sunrise/>상시·수시만 <b>{rollingCount}건</b>
      </button>
      {active && <button type="button" onClick={clear}>초기화</button>}
      <Sources value={conditions.origin}/>
    </div>
  </>;
  const rowView=(row:(typeof shown)[number])=>{
    const {item}=row, p=item.notice!, on=chosen===item.id;
    return <GrantRow key={item.id} id={item.id} notice={p.id} title={item.title} mark={symbols[typeOf(row)]} get={getOf(row).replace(/^[①-⑳]\s*/,"")} left={leftOf(row)}
      place={item.place||"지역 확인"} who={whoOf(p)} views={<Views item={item.id}/>}
      on={on} press={el=>fold(item.id,el)} heart={heart(item)}>{on&&space?.read(item)}</GrantRow>;
  };
  const list=<>
    <div ref={rail} className={space?g.folds:preview?c.grids+" "+c.peek:c.grids} aria-live="polite" onPointerOver={flow}>
      {ordered?(!!shown.length||!!apart)&&<section className={w.panel} aria-label="공고 목록">
        <ul className={w.rows}>{apart&&rowView(apart)}{shown.map(rowView)}</ul>
        {ordered.length>shown.length&&<button type="button" className={w.more} onClick={()=>setLimit(limit+pageSize)}>더 보기<small>{shown.length} / {ordered.length}</small></button>}
      </section>:shown.map(row=>{
        const {item,type:primary,label,detail,rolling}=row;
        const p=item.notice!;
        const type=typeOf(row);
        const left=leftOf(row);
        return <article key={item.id} className={c.grant} data-type={type}>
          <div className={c.read}>
            <div className={c.sky}>
              <div className={c.topline}>
                <strong><svg viewBox="0 0 24 24" aria-hidden="true"><path d={symbols[type]}/></svg>{type===primary?label:benefits[type]}</strong>
                <span data-rolling={rolling||undefined}>{left}</span>
              </div>
              <h3><Here className={c.openNotice} href={noticePath(p.id)} act={()=>open(item)}>{item.title}</Here></h3>
            </div>
            <GrantSummary notice={p} fallback={detail}/>
            <footer><span>{item.place||"지역 확인"}</span><span>{whoOf(p)}</span><Views item={item.id}/><span>{item.date}</span></footer>
          </div>
          {heart(item)}
        </article>;
      })}
    </div>
    {!shown.length && !apart && <div className={c.none}>
      {wait||(org?past?"마감된 공고가 없습니다.":"접수 중인 공고가 없습니다.":"조건에 맞는 공고가 없습니다.")} {conditions.benefit==="investment" && <Link href="/?tab=support&group=investors">투자사 보기<Orb small /></Link>}
    </div>}
    {!ordered && filtered.length>shown.length && (!preview || active) && <div className={s.load}>
      <button className={s.more} onClick={()=>setLimit(shown.length+12)}>공고 더 보기 <Icon name="down" size={16}/></button>
    </div>}
  </>;
  if(space) return <>
    {tools}
    <div className={g.body} ref={body}>
      {org&&atlas?<OrgCard key={org.id} org={org} atlas={atlas} close={leave}/>
        :spot&&there.length>0&&(many?<OrgList place={spot} orgs={there} pick={toOrg} close={()=>setMany(false)}/>:<OrgsButton place={spot} count={there.length} press={()=>setMany(true)}/>)}
      {list}{!org&&<div className={g.origin}><Sources value={conditions.origin}/></div>}
    </div>
  </>;
  return <>
    <HoloTitle en="GRANTS" ko="정부지원사업" sky="way">
      {navigate&&<TitleLink tab="support" navigate={navigate} name="지원사업" count={rows.length+"건"}/>}
    </HoloTitle>
    {tools}
    {list}
  </>;
}
