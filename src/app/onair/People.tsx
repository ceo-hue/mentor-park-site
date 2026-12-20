import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { MentorCard } from "@/app/mentoring/MentorCard";
import type { Plaza, PlazaMentor } from "@/lib/site/onair";
import { Icon } from "./Art";
import { BoardFilters } from "./BoardFilters";
import { fieldsOf, mentorFields } from "./directory";
import s from "./plaza.module.css";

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
  savedOnly?: boolean;
  all?: ReactNode;
};

export default function People({data,people,corner,savedOnly,all}:PeopleProps) {
  const events=data.events.filter(e=>e.mentors.length).sort((a,b)=>b.date.localeCompare(a.date));
  const [selectedField,setField]=useState("");
  const tagged=people.map(mentor=>({mentor,fields:fieldsOf(mentor.tags)}));
  const fields=mentorFields.map(({label})=>({
    id:label, label, count:tagged.filter(row=>row.fields.includes(label)).length,
  })).filter(option=>option.count>0);
  const field=fields.some(option=>option.id===selectedField)?selectedField:"";
  const shown=field?tagged.filter(row=>row.fields.includes(field)).map(row=>row.mentor):people;
  const title=savedOnly?"관심 멘토":"분야별 멘토";
  return <section id="crew" className={s.block}>
    {fields.length>0
      ? <BoardFilters title={title} en={savedOnly?"MY MENTORS":"MENTORS"} label="전문 분야" unit="명" value={field} onChange={setField} all={all}
          options={[{id:"",label:"전체 분야",count:people.length},...fields]}/>
      : <div className={s.heading}><h2>{title}<small>{shown.length}명</small></h2>{all}</div>}
    <div className={`${s.grid} ${s.mentorGrid}`} id="apply">{(all&&!field?shown.slice(0,3):shown).map(m=>{
      const meeting=events.find(e=>e.state!=="past"&&e.mentors.includes(m.slug));
      return <MentorCard key={m.slug} m={m}
        corner={corner(m)}
        note={meeting&&<Link className={s.meet} href={meeting.href}>{meeting.name} →</Link>}
      />;
    })}</div>
    {!shown.length&&<p>검색 조건에 맞는 멘토가 없습니다.</p>}
  </section>;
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
        {crew.length>4&&<b>+{crew.length-4}</b>}</span>
      참여 멘토 {crew.length}명<Icon name="down" size={15}/>
    </button>
    {open&&<ul>{crew.map(m=><li key={m.slug}>
      <Link prefetch={false} href={`/mentoring/mentors/${m.slug}`}>
        <i style={{backgroundImage:`url("${m.photo}")`}}/><span><strong>{m.name}</strong><small>{m.title}</small></span>
      </Link>
    </li>)}</ul>}
  </div>;
}
