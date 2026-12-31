import { openUntil, openWord } from "../support/catalog";
import { Here } from "./Here";
import { noticePath } from "./names";
import { Views } from "@/components/Views";
import { Orb } from "@/components/ui/Orb";
import { Dawn, Horizon, Saturn, Sunrise } from "@/components/ui/toggles/Marks";
import t from "@/components/ui/toggles/toggles.module.css";
import { useLoginView } from "@/components/member/LoginLink";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { HoloTitle } from "./HoloTitle";
import { Icon } from "./Art";
import { Origins, OriginTitle, Shelf, useFolds } from "./Origins";
import { byOrigin, headsOf, kindsOf, originOf, type Origin } from "./origin-list";
import { BoardFilters } from "./BoardFilters";
import { MapSearch } from "./MapSearch";
import { OrgCard, OrgList, OrgsButton } from "./OrgCard";
import { useAtlas } from "./useAtlas";
import type { Institution } from "../support/institutions/institutions";
import { GrantPane } from "./GrantPane";
import { GrantMap } from "./GrantMap";
import { PlacePicker } from "./PlacePicker";
import { exact, kmText, placeName, samePlace, spotsOf, useNear, usePlace } from "./place";
import type { Reach } from "../support/near";
import type { Stage } from "./MapStage";
import g from "./grants.module.css";
import type { Entry } from "../support/catalog";
import { defaultGrants, grantOrder, grantRows, grantPreview, filterGrants } from "./grantFilters";
import { benefits, deadlineLabel, EMPTY, targetLine, type Benefit } from "./benefits";
import { gainLine } from "@/lib/support/gain";
import { whoOf, type Item, type Tab } from "./directory";
import { destinations } from "./destinations";
import s from "./plaza.module.css";
import c from "./sections.module.css";

const AroundMap = dynamic(() => import("../support/NaverMap"), { ssr: false });
type Row = ReturnType<typeof filterGrants>["filtered"][number];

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

const symbols: Record<Benefit,string> = {
  grant:"M2 8h20v13H2zM6 8V4h12v4M7 12l2 6 3-6 3 6 2-6M6 15h12",
  space:"M3 21h18M5 21V5l10-2v18M15 9h4v12M9 8h2M9 12h2M9 16h2",
  investment:"M3 20V4M3 20h18M6 15l5-6 4 3 6-8M15 4h6v6",
  loan:"M12 2l9 4v5q0 7-9 11-9-4-9-11V6zM8 12l3 3 5-6",
  training:"M2 8l10-5 10 5-10 5zM6 11v6q6 5 12 0v-6M22 8v9",
  market:"M3 10h5l12-6v16L8 14H3zM8 10v4M6 14l2 6h3l-2-5",
  tech:"M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10",
  global:"M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2q-8 10 0 20 8-10 0-20",
  biz:"M5 21c0-6 2-12 7-18 5 6 7 12 7 18l-7-4zM12 8v4",
  event:"M4 6h16v15H4zM4 11h16M8 3v5M16 3v5M9 16h6",
  people:"M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M2 21q0-7 7-7t7 7M17 4a4 4 0 0 1 0 7M19 14q3 2 3 7",
  other:"M4 4h16v16H4zM8 9h8M8 14h6",
};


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
  /** 지원사업 화면일 때만: 타이틀 줄의 검색 자리, 오른쪽 지도와 그 자리에서 펼치는 공고 */
  space?:{find:HTMLElement|null; catalog:Entry[]; chosen?:Item; go:(id?:string)=>void; read:(item:Item)=>ReactNode;
    /** 휴대폰일 때만: 지도를 바탕에 둔 화면 */
    stage?:Stage; others:ReactNode; ask?:(text:string)=>void};
}) {
  const preview=!!navigate;
  const pageSize=preview?4:12;
  const [limit, setLimit]=useState(pageSize);
  const [query, search]=useState("");
  const [pointed, point]=useState<string>();
  useLoginView("grants",{query,limit},saved=>{
    search(saved.query);
    setLimit(saved.limit);
  });
  const rows=useMemo(()=>grantRows(items,minute),[items,minute]);
  // 지도에서 찾은 기관: 고르기를 잠시 비우고 그 기관의 공고만 본다. 닫으면 고르던 자리로 돌아온다
  const [org,setOrg]=useState<Institution>(), [many,setMany]=useState(false);
  const conditions=org?defaultGrants:kept;
  const spot=kept.region!=="all"&&(kept.district||kept.region==="세종")?{region:kept.region as string,district:kept.district}:undefined;
  const atlas=useAtlas(!!space&&(!!org||!!spot));
  const catalog=space?.catalog;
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
  const {filtered,benefitOptions,audienceOptions,regionOptions,nationCount,rollingCount,active,everywhere,originCounts}=useMemo(()=>filterGrants(rows,conditions,query,work),[rows,conditions,query,work]);
  const listed=useMemo(()=>new Set(filtered.map(r=>r.item.id)),[filtered]);
  const reach=useMemo(()=>new Set(everywhere.map(r=>r.item.id)),[everywhere]);
  const due=useMemo(()=>preview?null:grantOrder(filtered),[preview,filtered]);
  const chosen=space?.chosen?.id;
  // PC 의 내 위치: 고르면 오른쪽은 내 주변 지도, 왼쪽은 가까운 순
  const spaced=!!space&&!space.stage;
  const place=usePlace(), near=useNear(spaced&&!!place);
  const [around,setAround]=useState(true), [asking,setAsking]=useState(false), [home,setHome]=useState(0);
  const mine=spaced&&around&&!org&&conditions.region==="all"?place:undefined;
  const nearby=useMemo(()=>{
    if(!mine||!near||!due) return null;
    const sorted=near.byDistance(due.map(r=>({...r,district:r.item.notice!.district})),mine);
    return {sorted,spots:spotsOf(sorted)};
  },[mine,near,due]);
  // 지도의 별이나 주소로 연 공고도 목록에 보이게 한다
  const groups=useMemo(()=>{ const list:(Row&{reach?:Reach;km?:number})[]|undefined=nearby?.sorted??due??undefined; return list&&byOrigin(list); },[nearby,due]);
  const ordered=groups?.sorted;
  // 전체를 볼 때는 기관마다 한 줄씩 옆으로 넘기고, 모두 보기로 그 기관만 아래로 편다
  const brief=!!ordered&&!org&&conditions.origin==="all";
  const [unfolded,turnFold]=useFolds(!!query.trim(),chosen?{id:chosen,origin:originOf(space!.chosen!.notice!.source)}:undefined);
  const reached=Math.max(limit,1+(chosen&&ordered?ordered.findIndex(r=>r.item.id===chosen):-1));
  const shown:(Row&{reach?:Reach;km?:number})[]=ordered?brief?headsOf(ordered,pageSize,chosen):ordered.slice(0,reached):!active?grantPreview(filtered,limit):filtered.slice(0,limit);
  function update(next:Partial<typeof defaultGrants>) {
    leave();
    change({...conditions,...next});
    setLimit(pageSize);
    // 옆으로 넘기던 중에 조건을 바꾸면 첫 공고부터 보인다
    rail.current?.scrollTo({left:0,behavior:"instant"});
    if(chosen) space?.go();
  }
  const ask=space?.ask;
  useEffect(()=>ask?.(query),[ask,query]);
  const body=useRef<HTMLDivElement>(null), rail=useRef<HTMLDivElement>(null);
  /** 누른 카드가 화면의 어디에 있었는지: 위의 카드가 접혀도 그 자리에 둔다 */
  const held=useRef<{id:string;top:number}>(undefined);
  function fold(id:string,card:HTMLElement) {
    held.current={id,top:card.getBoundingClientRect().top};
    space?.go(chosen===id?undefined:id.slice(8));
  }
  useLayoutEffect(()=>{
    if(!spaced) return;
    const was=held.current, id=was?.id??chosen;
    held.current=undefined;
    const card=id&&body.current?.querySelector<HTMLElement>(`[data-id="${id}"]`);
    if(!card) return;
    if(was) {
      window.scrollBy({top:card.getBoundingClientRect().top-was.top,behavior:"instant"});
      if(chosen!==id) return;
      // 옆으로 넘기는 줄에서는 반쯤 보이던 카드를 다 보이게 옮긴다
      const shelf=card.closest<HTMLElement>("[data-shelf]");
      if(shelf) {
        const a=shelf.getBoundingClientRect(), b=card.getBoundingClientRect();
        if(b.right>a.right||b.left<a.left) shelf.scrollBy({left:b.left-a.left-4,behavior:"smooth"});
      }
      // 펼친 내용이 화면 아래로 넘치면 그만큼 올린다. 제목은 늘 보이게 둔다
      const {top}=card.getBoundingClientRect(), {bottom}=(card.closest("section")?.querySelector("[data-open]")??card).getBoundingClientRect(), edge=parseFloat(getComputedStyle(card).scrollMarginTop);
      const up=Math.min(bottom+80-innerHeight,top-edge);
      if(up>0) window.scrollBy({top:up,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
    } else card.scrollIntoView({block:"start",behavior:"instant"});
  },[chosen,spaced]);
  const leftOf=(r:(typeof filtered)[number])=>{
    const p=r.item.notice!, word=openWord(p);
    if (((p.semas && !p.semas.application) || (p.kocca && !p.kocca.time)) && p.end?.slice(0, 8) === minute.slice(0, 8)) return "오늘 마감 · 시간 확인";
    return word&&!r.undated?openUntil(word,p.end!,minute):r.undated?(/상\s*시/.test(p.period)?"상시":/수\s*시/.test(p.period)?"수시":"연중"):deadlineLabel(p.end,minute);
  };
  const typeOf=(r:(typeof filtered)[number])=>conditions.benefit==="all"?r.type:conditions.benefit;
  const getOf=({item:{notice:p},detail,label}:(typeof filtered)[number])=>p!.official&&p!.highlights&&!p!.highlights.ai?gainLine(p!.highlights,label):p!.highlights?.terms[0]||p!.highlights?.items.join(" · ")||(detail===EMPTY&&targetLine(p!)||detail);
  if(space?.stage&&due) return <GrantMap found={{filtered,benefitOptions,audienceOptions,regionOptions,nationCount,rollingCount,active,everywhere,originCounts}}
    sorted={due} conditions={conditions} update={next=>{leave();change({...conditions,...next});}}
    reset={()=>{leave();search("");change(defaultGrants);}} query={query} search={type} orgs={{org,atlas,there,many,setMany,toOrg,toPlace,leave}} heart={heart} active={active}
    words={r=>({type:typeOf(r)===r.type?r.label:benefits[typeOf(r)],get:getOf(r),left:leftOf(r)})}
    catalog={space.catalog} chosen={space.chosen} go={space.go} read={space.read} stage={space.stage} others={space.others}/>;
  function toOrigin(origin:Origin|"all") { update({origin}); rise(); }
  const tools=<>
    {space?.find && createPortal(<MapSearch value={query} onChange={type} toPlace={p=>{toPlace(p);rise();}} toOrg={o=>{toOrg(o,true);rise();}}/>,space.find)}
    <div className={c.grantTools}>
      <div className={c.grantPickers} data-space={!!space||undefined}>
        <BoardFilters art="brain" paired label="지역" unit="건" options={regionOptions} value={conditions.region}
          onChange={region=>update({region,district:"",nation:false})}/>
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
      {conditions.region!=="all" && conditions.region!=="전국" && nationCount>0 && <button type="button" aria-pressed={conditions.nation}
        onClick={()=>update({nation:!conditions.nation})}>전국 사업 함께 <b>{nationCount}건</b></button>}
      {active && <button type="button" onClick={()=>{search("");change(defaultGrants);leave();setLimit(pageSize);if(chosen) space?.go();}}>초기화</button>}
      <Origins options={originCounts} value={conditions.origin} onChange={toOrigin}/>
    </div>
  </>;
  const foldCard=(row:(typeof shown)[number])=>{
    const {item,label,type:primary,rolling}=row, p=item.notice!, type=typeOf(row), left=leftOf(row);
    const distance=row.reach==="내 지역"?"내 지역":row.km!==undefined&&kmText(row.km);
    return <article className={c.grant+" "+g.fold} data-type={type} data-id={item.id} data-on={chosen===item.id||undefined}
      onPointerEnter={()=>point(item.id)} onPointerLeave={()=>point(undefined)}>
      <div className={c.sky+" "+g.top}>
          <div className={c.topline}>
            <strong><svg viewBox="0 0 24 24" aria-hidden="true"><path d={symbols[type]}/></svg>{type===primary?label:benefits[type]}</strong>
            <span data-rolling={rolling||undefined}>{left}</span>
          </div>
          <h3 className={g.name}><Here className={c.openNotice} role="button" aria-expanded={chosen===item.id} href={noticePath(p.id)}
            act={e=>fold(item.id,e.currentTarget.closest("article")!)}>{item.title}</Here></h3>
          <p className={g.get}>{getOf(row)}</p>
          <div className={g.where}><b>{item.place||"지역 확인"}</b>{distance&&<i>{distance}</i>}<span className={g.who}>{whoOf(p)}</span><Views item={item.id}/><Dawn size={24}/></div>
      </div>
      {chosen===item.id&&!brief&&<div className={s.modal+" "+g.inside}><div>{space?.read(item)}</div></div>}
      {heart(item)}
    </article>;
  };
  const list=<>
    <div ref={rail} className={space?g.folds:preview?c.grids+" "+c.peek:c.grids} aria-live="polite" onPointerOver={flow}>
      {brief&&groups?[...groups.counts].map(([id,count])=>{
        const cards=shown.filter(r=>r.origin===id), now=cards.find(r=>r.item.id===chosen)?.item;
        return <Shelf key={id} id={id} count={count} shown={cards.length} first={cards[0]?.item.id} rail={g.rail}
          kinds={kindsOf(ordered!.filter(r=>r.origin===id))} unfolded={unfolded.has(id)} fold={()=>{turnFold(id);if(now) space?.go();}} all={()=>toOrigin(id)}
          open={now&&{title:now.title,close:()=>space?.go(),body:space?.read(now)}}>
          {cards.map(row=><li key={row.item.id}>{foldCard(row)}</li>)}
        </Shelf>;
      }):shown.map((row,index)=>{
        const {item,type:primary,label,detail,rolling}=row;
        const before=shown[index-1];
        const p=item.notice!;
        const type=typeOf(row);
        const left=leftOf(row);
        return <Fragment key={item.id}>
        {groups&&row.origin!==before?.origin&&<OriginTitle id={row.origin} count={groups.counts.get(row.origin)} className={c.due}/>}
        {space?foldCard(row):<article className={c.grant} data-type={type}>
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
        </article>}</Fragment>;
      })}
    </div>
    {!shown.length && <div className={c.none}>
      {org?"접수 중인 공고가 없습니다.":"조건에 맞는 공고가 없습니다."} {conditions.benefit==="investment" && <Link href="/?tab=support&group=investors">투자사 보기<Orb small /></Link>}
    </div>}
    {!brief && filtered.length>shown.length && (!preview || active) && <div className={s.load}>
      <button className={s.more} onClick={()=>setLimit(shown.length+12)}>공고 더 보기 <Icon name="down" size={16}/></button>
    </div>}
  </>;
  const rowOf=(id?:string)=>ordered?.find(r=>r.item.id===id);
  // 차례가 바뀌면 목록을 처음부터 보인다
  function rise() { if(body.current&&body.current.getBoundingClientRect().top<0) body.current.scrollIntoView({behavior:"instant"}); }
  function arrive() {
    update({region:"all",district:"",nation:false});
    setAround(true); setHome(n=>n+1); rise();
  }
  function approach() {
    if(!place) setAsking(true);
    else if(mine) setHome(n=>n+1);
    else arrive();
  }
  const site=org&&atlas?.placeOf(org);
  if(space) return <div className={g.split}>
    <div className={g.head}>{tools}</div>
    <GrantPane catalog={space.catalog} shown={listed} everywhere={reach} region={conditions.region==="all"?"":conditions.region} district={conditions.district}
      choose={(region,district)=>{
        update({region:(region||"all") as typeof conditions.region,district,nation:!!region&&region===conditions.region&&conditions.nation});
        rise();
      }}
      pointed={pointed} chosen={space.chosen} pick={space.go}
      org={org&&{name:org.name,cat:org.cat,region:site?.region??(org.region&&org.region!=="전국"?org.region:""),district:site?.district??""}}
      beside={!org&&there.length>0&&<OrgsButton count={there.length} open={many} press={()=>setMany(!many)}/>}
      around={mine&&<div className={g.around}>{near&&nearby&&<AroundMap desk me={mine} spots={nearby.spots} covered={0} home={home}
        at={chosen&&rowOf(chosen)?exact(rowOf(chosen)!):undefined} lit={pointed&&rowOf(pointed)?exact(rowOf(pointed)!):undefined}
        pick={p=>{const row=ordered?.find(r=>samePlace(p,exact(r)));if(row) space.go(row.item.id.slice(8));}}/>}</div>}
      tools={<>
        {mine&&<button type="button" className={g.mine} aria-label={"내 위치 "+placeName(mine)+", 바꾸기"} onClick={()=>setAsking(true)}><Icon name="pin" size={17}/>{placeName(mine)}</button>}
        <div className={g.tools}>
          {mine&&<button type="button" onClick={()=>{setAround(false);update({});rise();}}><Icon name="map" size={19}/>전국 지도</button>}
          <button type="button" aria-label="내 위치로" title="내 위치로" data-round={!!mine||undefined} onClick={approach}><Icon name="aim" size={mine?21:19}/>{!mine&&"내 위치"}</button>
        </div>
        {!chosen&&(org&&atlas?<OrgCard key={org.id} org={org} atlas={atlas} count={filtered.length} close={leave}/>
          :many&&spot&&there.length>0&&<OrgList place={spot} orgs={there} pick={toOrg} close={()=>setMany(false)}/>)}
      </>}/>
    {asking&&<PlacePicker place={place} close={()=>setAsking(false)} done={next=>{if(next) arrive();}}/>}
    <div className={g.body} ref={body}>{list}{space.others}</div>
  </div>;
  return <>
    <HoloTitle en="GRANTS" ko="정부지원사업" sky="way">
      {navigate&&<TitleLink tab="support" navigate={navigate} name="지원사업" count={rows.length+"건"}/>}
    </HoloTitle>
    {tools}
    {list}
  </>;
}
