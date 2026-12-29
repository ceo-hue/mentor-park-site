import { Orb } from "@/components/ui/Orb";
import { Dawn, Horizon, Saturn, Sunrise } from "@/components/ui/toggles/Marks";
import t from "@/components/ui/toggles/toggles.module.css";
import { useLoginView } from "@/components/member/LoginLink";
import Link from "next/link";
import { Fragment, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { coverBackground } from "@/app/pmf/_ui/Cover";
import { HoloTitle } from "./HoloTitle";
import { Icon, Shape } from "./Art";
import { BoardFilters, ToolSearch } from "./BoardFilters";
import { GrantPane } from "./GrantPane";
import g from "./grants.module.css";
import type { Entry } from "../support/catalog";
import { defaultGrants, grantGroups, grantRows, grantPreview, filterGrants } from "./grantFilters";
import { benefits, deadlineLabel, type Benefit } from "./benefits";
import type { Item, Tab } from "./directory";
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
  return {
    href: page === "home" ? "/" : "/?tab=" + page,
    onClick(event: React.MouseEvent<HTMLAnchorElement>) {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      navigate(page);
    },
  };
}

export function All({tab, navigate}: {tab: Destination; navigate: Navigate}) {
  const title = destinations.find(d=>d.tab===tab)?.title;
  return <a className={c.viewAll} aria-label={title+" 전체 보기"} {...pageLink(tab,navigate)}>
    전체 보기<Orb small />
  </a>;
}

/** 섹션 제목 줄 오른쪽 끝에서 전체 화면으로 가는 링크. 목록을 여는 다른 제목의 토글과 같은 모양이다. */
export function TitleLink({tab, navigate, name, count}: {tab: Destination; navigate: Navigate; name: string; count: string}) {
  const title = destinations.find(d=>d.tab===tab)?.title;
  return <div className={c.menuWrap+" "+t.art} data-art="brain">
    <a className={c.menuToggle} aria-label={title+" 전체 보기"} {...pageLink(tab,navigate)}>
      <span className={c.menuName}>{name}</span>
      <span className={c.menuSel}>전체 <b>{count}</b></span>
      <Saturn/>
    </a>
  </div>;
}

type Finder = { my: ReactNode; searching: boolean; toggleSearch: () => void };

/** 광장 메뉴: 메뉴 이름만 (건수 같은 아랫줄 설명 없이). 광장 첫 화면은 로고가 맡고, 오른쪽 끝에 검색과 MY가 있다. 돋보기는 바로 아래에 검색창(children)을 연다. */
export function PlazaIndex({tab, navigate, my, searching, toggleSearch, children}: { tab: Tab; navigate: (tab: Tab) => void; children?: ReactNode } & Finder) {
  return <div className={c.menuBar}>
    <nav className={s.width + " " + c.index} aria-label="광장 메뉴">
      {destinations.map(d => (
        <a key={d.tab} data-tab={d.tab} aria-current={tab===d.tab?"page":undefined} {...pageLink(d.tab,navigate)}>
          <Icon name={d.icon} size={21}/>
          <span>{d.title}</span>
          <Horizon/>
        </a>
      ))}
      <button type="button" className={c.finder} aria-label="검색" title="검색" aria-expanded={searching} onClick={toggleSearch}><Icon name="search" size={22}/></button>
      {my}
    </nav>
    {children}
  </div>;
}

/** 휴대폰 아래 탭: 네 섹션과 검색, MY (광장 첫 화면은 로고). */
export function PlazaDock({tab, navigate, className, my, searching, toggleSearch}: {
  tab: Tab; navigate: (tab: Tab) => void; className: string;
} & Finder) {
  return <nav className={className} aria-label="광장 섹션">
    {destinations.map(d => <button key={d.tab} data-tab={d.tab} aria-pressed={!searching && tab===d.tab} onClick={()=>navigate(d.tab)}>
      <Icon name={d.icon}/>{d.short}
    </button>)}
    <button aria-expanded={searching} onClick={toggleSearch}><Icon name="search"/>검색</button>
    {my}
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
  other:"M4 4h16v16H4zM8 9h8M8 14h6",
};


function BrainLink() {
  return <Link prefetch={false} className={c.brain} href="/support" data-once>
    <i aria-hidden="true"/>
    <span><strong>지원사업 브레인</strong>지역 · 창업 단계</span>
    <b className={c.go}>조건으로 찾기<Orb/></b>
  </Link>;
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

export function GrantBoard({items, minute, open, heart, navigate, conditions, change, space}: Cards & {
  minute:string; open:(item:Item)=>void;
  /** 광장 미리 보기일 때만: 제목 줄에서 전체 화면으로 간다 */
  navigate?:Navigate;
  conditions:typeof defaultGrants; change:(next:typeof defaultGrants)=>void;
  /** 지원사업 화면일 때만: 오른쪽 지도와 그 자리에서 펼치는 공고 */
  space?:{catalog:Entry[]; chosen?:Item; go:(id?:string)=>void; read:(item:Item)=>ReactNode};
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
  const {filtered,benefitOptions,audienceOptions,regionOptions,nationCount,rollingCount,active,everywhere}=useMemo(()=>filterGrants(rows,conditions,query),[rows,conditions,query]);
  const listed=useMemo(()=>new Set(filtered.map(r=>r.item.id)),[filtered]);
  const reach=useMemo(()=>new Set(everywhere.map(r=>r.item.id)),[everywhere]);
  const groups=useMemo(()=>preview?null:grantGroups(filtered,minute),[preview,filtered,minute]);
  const chosen=space?.chosen?.id;
  // 지도의 별이나 주소로 연 공고도 목록에 보이게 한다
  const reached=Math.max(limit,1+(chosen&&groups?groups.sorted.findIndex(r=>r.item.id===chosen):-1));
  const shown:((typeof filtered)[number]&{due?:string})[]=groups?groups.sorted.slice(0,reached):!active?grantPreview(filtered,limit):filtered.slice(0,limit);
  function update(next:Partial<typeof defaultGrants>) {
    change({...conditions,...next});
    setLimit(pageSize);
    if(chosen) space?.go();
  }
  const body=useRef<HTMLDivElement>(null);
  /** 누른 카드가 화면의 어디에 있었는지: 위의 카드가 접혀도 그 자리에 둔다 */
  const held=useRef<{id:string;top:number}>(undefined);
  function fold(id:string,card:HTMLElement) {
    held.current={id,top:card.getBoundingClientRect().top};
    space?.go(chosen===id?undefined:id.slice(8));
  }
  const spaced=!!space;
  useLayoutEffect(()=>{
    if(!spaced) return;
    const was=held.current, id=was?.id??chosen;
    held.current=undefined;
    const card=id&&body.current?.querySelector<HTMLElement>(`[data-id="${id}"]`);
    if(!card) return;
    if(was) {
      window.scrollBy({top:card.getBoundingClientRect().top-was.top,behavior:"instant"});
      if(chosen!==id) return;
      // 펼친 내용이 화면 아래로 넘치면 그만큼 올린다. 제목은 늘 보이게 둔다
      const {top,bottom}=card.getBoundingClientRect(), edge=parseFloat(getComputedStyle(card).scrollMarginTop);
      const up=Math.min(bottom+80-innerHeight,top-edge);
      if(up>0) window.scrollBy({top:up,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
    } else card.scrollIntoView({block:"start",behavior:"instant"});
  },[chosen,spaced]);
  const tools=<>
    <div className={c.grantTools}>
      {!preview && <ToolSearch label="지원사업 검색" placeholder="사업명·기관·지역 검색" value={query}
        onChange={v=>{search(v);setLimit(pageSize);if(chosen) space?.go();}}/>}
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
      {active && <button type="button" onClick={()=>{search("");update(defaultGrants);}}>초기화</button>}
    </div>
  </>;
  const list=<>
    <div className={space?g.folds:c.grids} aria-live="polite" onPointerOver={flow}>
      {shown.map(({item,type:primary,label,detail,rolling,due},index)=>{
        const p=item.notice!;
        const type=conditions.benefit==="all"?primary:conditions.benefit;
        const left=rolling?(/상\s*시/.test(p.period)?"상시":/수\s*시/.test(p.period)?"수시":"연중"):deadlineLabel(p.end,minute);
        return <Fragment key={item.id}>
        {due&&due!==shown[index-1]?.due&&<h3 className={c.due}>{due}<b>{groups?.counts.get(due)}건</b></h3>}
        {space?<article className={c.grant+" "+g.fold} data-type={type} data-id={item.id} data-on={chosen===item.id||undefined}
          onPointerEnter={()=>point(item.id)} onPointerLeave={()=>point(undefined)}>
          <div className={c.sky+" "+g.top}>
              <div className={c.topline}>
                <strong><svg viewBox="0 0 24 24" aria-hidden="true"><path d={symbols[type]}/></svg>{type===primary?label:benefits[type]}</strong>
                <span data-rolling={rolling||undefined}>{left}</span>
              </div>
              <h3 className={g.name}><button className={c.openNotice} aria-expanded={chosen===item.id}
                onClick={e=>fold(item.id,e.currentTarget.closest("article")!)}>{item.title}</button></h3>
              <p className={g.get}>{p.highlights?.terms[0]||p.highlights?.items.join(" · ")||detail}</p>
              <div className={g.where}><b>{item.place||"지역 확인"}</b><span>{p.agency||p.host}</span><Dawn size={24}/></div>
          </div>
          {chosen===item.id&&<div className={s.modal+" "+g.inside}><div>{space.read(item)}</div></div>}
          {heart(item)}
        </article>:<article className={c.grant} data-type={type}>
          <div className={c.read}>
            <div className={c.sky}>
              <div className={c.topline}>
                <strong><svg viewBox="0 0 24 24" aria-hidden="true"><path d={symbols[type]}/></svg>{type===primary?label:benefits[type]}</strong>
                <span data-rolling={rolling||undefined}>{left}</span>
              </div>
              <h3><button className={c.openNotice} onClick={()=>open(item)}>{item.title}</button></h3>
            </div>
            <GrantSummary notice={p} fallback={detail}/>
            <footer><span>{item.place||"지역 확인"}</span><span>{p.agency||p.host}</span><span>{item.date}</span></footer>
          </div>
          {heart(item)}
        </article>}</Fragment>;
      })}
    </div>
    {!shown.length && <div className={c.none}>
      조건에 맞는 공고가 없습니다. {conditions.benefit==="investment" && <Link href="/?tab=support&group=investors">투자사 보기<Orb small /></Link>}
    </div>}
    {filtered.length>shown.length && (!preview || active) && <div className={s.load}>
      <button className={s.more} onClick={()=>setLimit(shown.length+12)}>공고 더 보기 <Icon name="down" size={16}/></button>
    </div>}
  </>;
  if(space) return <div className={g.split}>
    <div className={g.head}>{tools}</div>
    <GrantPane catalog={space.catalog} shown={listed} everywhere={reach} region={conditions.region==="all"?"":conditions.region} district={conditions.district}
      choose={(region,district)=>{
        update({region:(region||"all") as typeof conditions.region,district,nation:!!region&&region===conditions.region&&conditions.nation});
        if(body.current&&body.current.getBoundingClientRect().top<0) body.current.scrollIntoView({behavior:"instant"});
      }}
      pointed={pointed} chosen={space.chosen} pick={space.go}/>
    <div className={g.body} ref={body}>{list}</div>
  </div>;
  return <>
    <HoloTitle en="GRANTS" ko="정부지원사업" sky="way">
      {navigate&&<TitleLink tab="support" navigate={navigate} name="지원사업" count={rows.length+"건"}/>}
    </HoloTitle>
    {tools}
    {list}
    <BrainLink/>
  </>;
}

export function Showroom({items,heart,preview,filtered}:Cards & {filtered:boolean}) {
  return <>
    {!!items.length && <div className={c.ideas}>
      {items.map(item=>{
        const idea=item.idea!;
        return <article key={idea.id} className={c.idea}>
          <Link href={item.href} prefetch={false}>
            <div className={c.cover} style={{backgroundImage:coverBackground(idea.id)}}>
              <span>{item.kind}</span>
              <h3>{item.title}</h3>
              <p>{idea.tagline}</p>
            </div>
            <div className={c.reactions}>
              {idea.responses>=3?<><b>공명 {idea.resonance}%</b><meter max={100} value={idea.resonance} aria-label="공명 점수"/></>
                :<b>{idea.responses?"응답 모으는 중":"첫 응답 대기"}</b>}
              <span>응답 {idea.responses}명</span>
            </div>
          </Link>
          {heart(item)}
        </article>;
      })}
    </div>}
    {filtered&&!items.length&&<p role="status" className={c.none}>이 단계에 공개된 아이디어가 없습니다.</p>}
    {(preview || !items.length) && <div className={c.invite}>
      <Shape id="pmf"/>
      <div>
        <strong>내 아이디어의 첫 반응</strong>
        <p>상세페이지 · 경험 응답 · 공명 점수</p>
        <Link className={c.go} href="/pmf/new">아이디어 올리기<Orb/></Link>
      </div>
    </div>}
  </>;
}
