import { Views } from "@/components/Views";
import { Orb } from "@/components/ui/Orb";
import { useLoginView } from "@/components/member/LoginLink";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Dawn } from "@/components/ui/toggles/Marks";
import { MentorCard } from "@/app/mentoring/MentorCard";
import type { Plaza, PlazaMentor } from "@/lib/site/onair";
import { Icon } from "./Art";
import { BoardFilters } from "./BoardFilters";
import { ManySwitch, MenuHead } from "./MenuHead";
import { fieldsOf, mentorFields } from "./directory";
import s from "./plaza.module.css";
import c from "./sections.module.css";

export function Profile({m}:{m:PlazaMentor}) {
  return <Link prefetch={false} className={s.person} href={`/mentoring/mentors/${m.slug}`}>
    <div style={{backgroundImage:`url("${m.photo}")`}}/>
    <div><strong>{m.name} 멘토</strong><p>{m.tags.join(" · ")}</p></div>
  </Link>;
}

type PeopleProps = {
  data: Plaza;
  people: PlazaMentor[];
  corner: (mentor: PlazaMentor) => ReactNode;
  all?: ReactNode;
  /** 멘토 메뉴의 검색창. 광장 홈에는 없다 */
  find?: ReactNode;
};

export default function People({data,people,corner,all,find}:PeopleProps) {
  const events=data.events.filter(e=>e.mentors.length).sort((a,b)=>b.date.localeCompare(a.date));
  const [selectedField,setField]=useState("");
  useLoginView("people",selectedField,setField);
  const tagged=people.map(mentor=>({mentor,fields:fieldsOf(mentor.tags)}));
  const fields=mentorFields.map(({label})=>({
    id:label, label, count:tagged.filter(row=>row.fields.includes(label)).length,
  })).filter(option=>option.count>0);
  const field=fields.some(option=>option.id===selectedField)?selectedField:"";
  const shown=field?tagged.filter(row=>row.fields.includes(field)).map(row=>row.mentor):people;
  const title="분야별 멘토";
  const options=[{id:"",label:"전체",count:people.length},...fields];
  const cards=shown.map(m=>{
    const meeting=events.find(e=>e.state!=="past"&&e.mentors.includes(m.slug));
    return <MentorCard key={m.slug} m={m}
      corner={corner(m)} views={<Views item={"mentor:"+m.slug}/>}
      note={meeting&&<Link className={s.meet} href={meeting.href}>{meeting.name}<Orb small /></Link>}
    />;
  });
  return <section id="crew" className={s.block}>
    {find ? <MenuHead name={title} find={find} pick={<ManySwitch label="전문 분야" short="분야" unit="명" value={field} onChange={setField} options={options}/>}/>
      : fields.length>0
      ? <BoardFilters art="synapse" title={title} en="MENTORS" label="전문 분야" unit="명" value={field} onChange={setField} all={all} options={options}/>
      : <div className={s.heading}><h2>{title}<small>{shown.length}명</small></h2>{all}</div>}
    {all && !field
      ? <MentorRail count={shown.length} all={all}>{cards}</MentorRail>
      : <div className={s.grid+" "+s.mentorGrid} id="apply">{cards}</div>}
    {!shown.length&&<p role="status" className={c.none}>조건에 맞는 멘토가 없습니다.</p>}
  </section>;
}

/** 광장의 한 줄만 가로로 넘긴다. 전체 보기와 분야별 결과는 기존 격자를 유지한다. */
function MentorRail({children,count,all}:{children:ReactNode;count:number;all:ReactNode}) {
  const rail=useRef<HTMLDivElement>(null);
  const [first,setFirst]=useState(0);
  const [size,setSize]=useState(3);

  const stride=useRef(0);
  const track=useCallback(()=>{
    const box=rail.current;
    if (box && stride.current) setFirst(Math.max(0, Math.min(count-1, Math.round(box.scrollLeft/stride.current))));
  },[count]);

  // 스크롤 중에는 카드 폭을 다시 측정하지 않는다.
  useEffect(()=>{
    const box=rail.current;
    if (!box) return;
    const observer=new ResizeObserver(()=>{
      const gap=parseFloat(getComputedStyle(box).columnGap);
      const step=(box.firstElementChild?.getBoundingClientRect().width ?? 0)+gap;
      if (!step) return;
      stride.current=step;
      setSize(Math.max(1,Math.round((box.clientWidth+gap)/step)));
      track();
    });
    observer.observe(box);
    return ()=>observer.disconnect();
  },[track]);
  const move=useCallback((index:number,behavior:ScrollBehavior="instant")=>{
    const box=rail.current;
    if (!box) return;
    const card=box.children[Math.max(0,Math.min(index,count-1))] as HTMLElement;
    if (card) box.scrollTo({left:card.offsetLeft-(box.firstElementChild as HTMLElement).offsetLeft,behavior});
  },[count]);
  useLoginView("mentorIndex",first,move);

  const last=Math.min(count,first+size);
  return <>
    <div className={s.grid+" "+s.mentorGrid+" "+s.mentorRail} id="apply" ref={rail}
      role="region" aria-label="전체 멘토 둘러보기" onScroll={track}>
      {children}
    </div>
    {count>size && <div className={s.mentorNav}>
      <div className={s.controls}>
        <button type="button" aria-label="이전 멘토" aria-controls="apply" disabled={!first}
          onClick={()=>move(Math.floor((first-1)/size)*size,"auto")}><Icon name="prev" size={18}/></button>
        <span aria-live="polite" aria-atomic="true">{first+1}{size>1 && "–"+last} <em>/ {count}명</em></span>
        <button type="button" aria-label="다음 멘토" aria-controls="apply" disabled={last>=count}
          onClick={()=>move(last,"auto")}><Icon name="next" size={18}/></button>
      </div>
      {all}
    </div>}
  </>;
}

/** 행사 카드 아래: 참여 멘토 얼굴 줄. 누르면 펼쳐지고, 멘토를 누르면 멘토 페이지로 간다 */
export function EventCrew({slugs,mentors}:{slugs:string[];mentors:PlazaMentor[]}) {
  const [open,setOpen]=useState(false);
  const box=useRef<HTMLDivElement>(null);
  // 바깥을 누르거나 Esc를 누르면 닫는다
  useEffect(()=>{
    if(!open) return;
    const away=(e:PointerEvent)=>{if(!box.current?.contains(e.target as Node)) setOpen(false);};
    const esc=(e:KeyboardEvent)=>{if(e.key==="Escape") setOpen(false);};
    document.addEventListener("pointerdown",away);
    document.addEventListener("keydown",esc);
    return ()=>{document.removeEventListener("pointerdown",away);document.removeEventListener("keydown",esc);};
  },[open]);
  const crew=slugs.flatMap(slug=>mentors.filter(m=>m.slug===slug));
  if(!crew.length) return null;
  return <div className={s.crew} ref={box}>
    <button aria-expanded={open} onClick={()=>setOpen(!open)}>
      <span className={s.faces}>{crew.slice(0,4).map(m=><i key={m.slug} style={{backgroundImage:`url("${m.photo}")`}}/>)}
        {crew.length>2&&<b data-few={crew.length<5||undefined}><em>+{crew.length-4}</em><em>+{crew.length-2}</em></b>}</span>
      참여 멘토 {crew.length}명<Dawn size={24}/>
    </button>
    {open&&<ul>{crew.map(m=><li key={m.slug}>
      <Link prefetch={false} href={`/mentoring/mentors/${m.slug}`}>
        <i style={{backgroundImage:`url("${m.photo}")`}}/><span><strong>{m.name}</strong><small>{m.title}</small></span>
      </Link>
    </li>)}</ul>}
  </div>;
}
