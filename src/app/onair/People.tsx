import Link from "next/link";
import { useState } from "react";
import { MentorCard } from "@/app/mentoring/MentorCard";
import type { Member } from "@/components/member/useMember";
import type { Plaza, PlazaMentor } from "@/lib/site/onair";
import { Icon } from "./Art";
import { fieldsOf, mentorFields } from "./directory";
import s from "./plaza.module.css";

export function Profile({m}:{m:PlazaMentor}) {
  return <Link prefetch={false} className={s.person} href={`/mentoring/mentors/${m.slug}`}>
    <div style={{backgroundImage:`url("${m.photo}")`}}/>
    <div><strong>{m.name} 멘토</strong><p>{m.tags.join(" · ")}</p></div>
  </Link>;
}

function CardCorner({member,slug}:{member:Member|null|undefined;slug:string}) {
  const style="relative mb-1 inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full bg-white/75 px-3 text-xs font-bold text-ink/75 shadow-sm backdrop-blur hover:bg-white hover:text-planet-ink";
  if(member?.role!=="mentor"&&member?.role!=="admin") return null;
  const href=member.role==="mentor"?member.home:"/mentoring/admin?mentor="+encodeURIComponent(slug);
  return <Link prefetch={false} href={href} className={style}>멘토 관리 →</Link>;
}

export default function People({data,people,member,pick,select}:{data:Plaza;people:PlazaMentor[];member:Member|null|undefined;pick:string;select:(key:string)=>void}) {
  const events=data.events.filter(e=>e.mentors.length).sort((a,b)=>b.date.localeCompare(a.date));
  const event=events.find(e=>e.key===pick);
  const [field,setField]=useState("");
  const fields=mentorFields.map(f=>f.label).filter(label=>people.some(m=>fieldsOf(m.tags).includes(label)));
  const shown=people.filter(m=>(!event||event.mentors.includes(m.slug))&&(!field||fieldsOf(m.tags).includes(field)));
  return <section id="crew" className={s.block}>
    <div className={s.heading}>
      <h2>{event?"참여 멘토·연사":field?field+" 멘토":"분야별 멘토"}<small>{shown.length}명</small></h2>
      <Link className={s.more} href="/universe/mentor"><Icon name="cube" size={16}/>3D 멘토 찾기</Link>
    </div>
    {fields.length>1&&<div className={s.filters} role="group" aria-label="분야로 멘토 찾기">
      {["",...fields].map(f=><button key={f||"all"} aria-pressed={field===f} onClick={()=>setField(f)}>{f||"전체 분야"}</button>)}
    </div>}
    {!!events.length&&<div className={s.selector}>
      <select value={event?.key??""} aria-label="참여 행사로 멘토 찾기" onChange={e=>select(e.target.value)}>
        <option value="">전체 멘토</option>
        {events.map(e=><option value={e.key} key={e.key}>{e.name}</option>)}
      </select>
      {event&&<><a target={event.external?"_blank":undefined} rel="noopener noreferrer" href={event.href}>행사 보기 ↗</a>
        <button onClick={()=>select("")}>선택 해제</button></>}
    </div>}
    <div className={`${s.grid} ${s.mentorGrid}`} id="apply">{shown.map(m=>{
      const meeting=events.find(e=>e.state!=="past"&&e.mentors.includes(m.slug));
      return <MentorCard key={m.slug} m={m}
        corner={<CardCorner member={member} slug={m.slug}/>}
        note={meeting&&<Link className={s.meet} href={meeting.href}>{meeting.name} →</Link>}
      />;
    })}</div>
    {!shown.length&&<p>검색 조건에 맞는 멘토가 없습니다.</p>}
  </section>;
}
