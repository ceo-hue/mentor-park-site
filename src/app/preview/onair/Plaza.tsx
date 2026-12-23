"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { BrandLogo } from "@/components/ui/LogoMark";
import { sections, destinations, programs, guides, features, type Section, type Item, type Mentor } from "./catalog";
import Pass from "@/app/onair/Pass";
import { Shape, Icon } from "@/app/onair/Art";
import s from "@/app/onair/plaza.module.css";

const catalog = [...programs, ...guides];
type View = Section | "관심" | "내 일정" | "검색";
const personal = [{label:"관심", icon:"heart"}, {label:"내 일정", icon:"calendar"}] as const;
const normalize = (value:string) => value.toLowerCase().replace(/\s+/g,"");

function Spotlight({ open }: { open:(item:Item)=>void }) {
  const [index, setIndex] = useState(0);
  const start = useRef(0);
  const current = features[index];
  const item = programs.find(i=>i.id===current.id)!;
  const change = (by:number) => setIndex(i=>(i+by+features.length)%features.length);
  return <section aria-label="추천 프로그램" data-dark={!!index} className={s.hero}
    onTouchStart={e=>{start.current=e.touches[0].clientX;}}
    onTouchEnd={e=>{const dx=e.changedTouches[0].clientX-start.current; if(Math.abs(dx)>55) change(dx>0?-1:1);}}>
    <div className={s.slide} key={item.id}>
      {item.shape ? <Shape id={item.shape}/> : <Pass demo/>}
      <div className={s.copy} aria-live="polite">
        <p className={s.eyebrow}><span/>{current.badge}</p>
        <h1>{current.title[0]}<br/>{current.title[1]}</h1>
        <p className={s.line}>{current.line}</p>
        <p className={s.when}>{item.date}<i/>{item.place}</p>
        <button className={s.cta} onClick={()=>open(item)}>자세히 보기 <Icon name="arrow" size={17}/></button>
      </div>
    </div>
    <div className={s.controls}>
      <button onClick={()=>change(-1)} aria-label="이전 추천"><Icon name="prev" size={17}/></button>
      <span>0{index+1} <em>/ 03</em></span>
      <button onClick={()=>change(1)} aria-label="다음 추천"><Icon name="next" size={17}/></button>
    </div>
  </section>;
}

export default function Plaza({crew}:{crew:Mentor[]}) {
  const [view,setView]=useState<View>("광장");
  const [query,setQuery]=useState("");
  const [group,setGroup]=useState("전체");
  const [liked,setLiked]=useState<string[]>([]);
  const [schedule,setSchedule]=useState<string[]>([]);
  const [detail,setDetail]=useState<Item>();
  const [expanded,setExpanded]=useState(false);
  const dialog=useRef<HTMLDialogElement>(null);
  const input=useRef<HTMLInputElement>(null);
  const home=view==="광장";
  const lookup=view==="검색";
  const active=sections.find(t=>t===view);
  const matches=(values:string[])=>normalize(values.join(" ")).includes(normalize(query));
  const filterMentors=crew.filter(m=>!lookup || matches([m.name,m.title,...m.tags]));
  const items=catalog.filter(i=>{
    if (home) return !i.url && (group==="전체"||i.group===group);
    if (lookup) return matches([i.title,i.kind,i.group,i.place,i.body,i.mentor===undefined?"":crew[i.mentor].name]);
    if (view==="관심") return liked.includes(i.id);
    if (view==="내 일정") return schedule.includes(i.id);
    return i.group===view;
  });
  function navigate(next:View) {
    setView(next);setExpanded(false);setGroup("전체");
    if(next!=="검색") setQuery("");
    window.scrollTo({top:0,behavior:"instant"});
  }
  function open(item?:Item) { setDetail(item);dialog.current?.showModal(); }
  function toggle(list:string[],id:string) {return list.includes(id)?list.filter(v=>v!==id):[...list,id];}
  function heart(i:Item) {
    const on=liked.includes(i.id);
    return <button className={s.heart} aria-label={i.title+" 관심 저장"} aria-pressed={on} onClick={()=>setLiked(toggle(liked,i.id))}><Icon name="heart" size={19} filled={on}/></button>;
  }
  const mine=personal.map(({label,icon})=><button key={label} onClick={()=>navigate(label)} aria-pressed={view===label}>
    <Icon name={icon}/>{label}{(label==="관심"?liked:schedule).length>0 && <i/>}</button>);
  const my=<button className={s.my} onClick={()=>open()}><Icon name="user"/>MY</button>;
  const showCrew=(home||view==="멘토링"||lookup)&&filterMentors.length>0;
  const saved=detail && schedule.includes(detail.id);
  const mentor=detail?.mentor===undefined?null:crew[detail.mentor];
  return <div className={s.plaza}>
    <header className={s.header}>
      <div className={s.width}>
        <div className={s.top}>
          <Link href="/" aria-label="온에어플래닛 홈"><BrandLogo className={s.logo}/></Link>
          <form className={s.search} role="search" onSubmit={e=>{e.preventDefault();navigate("검색"); input.current?.blur();}}>
            <input type="search" ref={input} placeholder="행사, 멘토, 지원사업을 검색해 보세요" aria-label="광장 통합 검색" value={query}
              onChange={e=>{setQuery(e.target.value);navigate(e.target.value?"검색":"광장");}}/>
            <button aria-label="검색"><Icon name="search" size={23}/></button>
          </form>
          <div className={s.tools}>{mine}{my}</div>
        </div>
        <div className={s.menu}>
          <nav aria-label="광장 메뉴">{sections.map((t,i)=><button key={t} aria-current={view===t?"page":undefined} onClick={()=>navigate(t)}>
            {i===0&&<><i/><span>ON AIR</span></>}{t}</button>)}</nav>
          <Link href="/universe"><Icon name="cube" size={17}/>3D로 둘러보기</Link>
        </div>
      </div>
    </header>
    <main className={s.width}>
      {home&&<Spotlight open={open}/>}
      <section className={s.block}>
        <div className={s.heading}>
          <h2 aria-live="polite">{home?"모집 중인 프로그램":lookup?(query.trim()?"‘"+query+"’ 검색 결과":"전체 탐색"):view}
            {!home&&<small>{items.length+(lookup?filterMentors.length:0)}</small>}</h2>
          {home&&<div className={s.filters}>{["전체",...sections.slice(1,5)].map(g=>
            <button key={g} aria-pressed={group===g} onClick={()=>{setGroup(g);setExpanded(false);}}>{g}</button>)}</div>}
          {home && items.length>4&&<button className={s.more} onClick={()=>setExpanded(!expanded)}>{expanded?"접기":"전체 보기"}<Icon name={expanded?"down":"next"} size={16}/></button>}
        </div>
        {active && destinations[active]&&<nav aria-label="관련 서비스" className={s.links}>{destinations[active].map(([label,url])=><Link key={label} href={url}>{label}<Icon name="arrow" size={16}/></Link>)}</nav>}
        <div className={s.grid}>
          {(home&&!expanded?items.slice(0,4):items).map(i=><article key={i.id} className={s.card}>
            <button className={s.cardBody} onClick={()=>open(i)}>
              <div className={s.photo} data-id={i.id} style={{backgroundImage:`url(${i.photo})`}}>
                {i.shape&&<Shape id={i.shape}/>}
                <span>{i.kind}</span>
              </div>
              <h3>{i.title}</h3>
              <p>{i.date}<i/>{i.place}</p>
            </button>
            {heart(i)}
          </article>)}
        </div>
        {!items.length&&!showCrew&&<div className={s.empty}>
          <p>{view==="내 일정"?"아직 담은 일정이 없어요.":view==="관심"?"마음에 드는 프로그램의 하트를 눌러 보세요.":"검색어와 일치하는 결과가 없어요."}</p>
          <button className={s.cta} onClick={()=>navigate("광장")}>프로그램 둘러보기</button>
        </div>}
      </section>
      {showCrew&&<section className={s.block}>
        <div className={s.heading}><h2>{lookup?"멘토 검색 결과":"분야별 멘토"}</h2>
          <Link className={s.more} href="/universe/mentor"><Icon name="cube" size={16}/>3D 멘토 찾기</Link>
        </div>
        <div className={s.grid}>{filterMentors.map(m=><Link className={s.person} key={m.slug} href={`/mentoring/mentors/${m.slug}`}>
          <div style={{backgroundImage:`url("${m.photo}")`}}/><div><strong>{m.name} 멘토</strong><p>{m.tags.slice(0,2).join(" · ")}</p></div>
        </Link>)}</div>
      </section>}
      <footer style={{padding:"26px 0 40px",color:"var(--sub)",fontSize:13}}>온에어광장 디자인 시안 · 프로그램과 일정은 예시입니다.<Link href="/universe">3D로 둘러보기 ↗</Link></footer>
    </main>
    <nav className={s.dock} aria-label="바로가기">
      <button aria-pressed={home} onClick={()=>navigate("광장")}><Icon name="home"/>광장</button>
      <button aria-pressed={lookup} onClick={()=>{navigate("검색"); input.current?.focus();}}><Icon name="search"/>탐색</button>
      {mine}{my}
    </nav>
    <dialog ref={dialog} className={s.modal} aria-label={detail?.title||"MY"} onClick={e=>{if(e.target===dialog.current)dialog.current?.close();}}>
      <div>
        <button className={s.close} aria-label="닫기" onClick={()=>dialog.current?.close()}><Icon name="close"/></button>
        {detail?<><p className={s.eyebrow}>{detail.kind} · 시안</p>
          <h2>{detail.title}</h2><p className={s.when}>{detail.date}<i/>{detail.place}</p>
          <p>{detail.body}</p><p>대상　{detail.audience}</p>
          {mentor&&<Link className={s.person} href={`/mentoring/mentors/${mentor.slug}`}>
            <div style={{backgroundImage:`url("${mentor.photo}")`}}/><div><strong>{mentor.name} 멘토</strong><p>{mentor.tags.join(" · ")}</p></div><Icon name="next" size={16}/></Link>}
          <div className={s.actions}>{heart(detail)}
            {detail.url?<Link href={detail.url} className={s.cta}>{detail.action} →</Link>:<button className={s.cta} onClick={()=>setSchedule(toggle(schedule,detail.id))}>
              {saved?<><Icon name="check" size={16}/>내 일정에서 빼기</>:detail.action+" 미리보기"}</button>}</div>
          {!detail.url&&<small aria-live="polite">{saved?"내 일정에 담았습니다. 실제 신청은 전송되지 않습니다.":"시안에서는 내 일정에만 추가됩니다."}</small>}
        </>:<><h2>MY</h2><p>관심 프로그램과 신청 일정을 확인하세요.</p>
          <div className={s.links}>{personal.map(({label})=><button key={label} onClick={()=>{dialog.current?.close(); navigate(label);}}>{label} {(label==="관심"?liked:schedule).length}</button>)}</div>
          <Link className={s.cta} href="/my">로그인 · 내 워크스페이스 <Icon name="arrow"/></Link></>}
      </div>
    </dialog>
  </div>;
}
