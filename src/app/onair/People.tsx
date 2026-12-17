import Link from "next/link";
import type { Plaza, PlazaMentor } from "@/lib/site/onair";
import { Icon } from "./Art";
import s from "./plaza.module.css";

export function Profile({m}:{m:PlazaMentor}) {
  return <Link prefetch={false} className={s.person} href={`/mentoring/mentors/${m.slug}`}>
    <div style={{backgroundImage:`url("${m.photo}")`}}/>
    <div><strong>{m.name} 멘토</strong><p>{m.tags.join(" · ")}</p></div>
  </Link>;
}

export default function People({data,people,pick,select}:{data:Plaza;people:PlazaMentor[];pick:string;select:(key:string)=>void}) {
  const events=data.events.filter(e=>e.mentors.length).sort((a,b)=>b.date.localeCompare(a.date));
  const event=events.find(e=>e.key===pick);
  const shown=event?people.filter(m=>event.mentors.includes(m.slug)):people;
  return <section id="crew" className={s.block}>
    <div className={s.heading}>
      <h2>{event?"참여 멘토·연사":"분야별 멘토"}<small>{shown.length}명</small></h2>
      <Link className={s.more} href="/universe/mentor"><Icon name="cube" size={16}/>3D 멘토 찾기</Link>
    </div>
    {!!events.length&&<div className={s.selector}>
      <select value={event?.key??""} aria-label="참여 행사로 멘토 찾기" onChange={e=>select(e.target.value)}>
        <option value="">전체 멘토</option>
        {events.map(e=><option value={e.key} key={e.key}>{e.name}</option>)}
      </select>
      {event&&<><a target={event.external?"_blank":undefined} rel="noopener noreferrer" href={event.href}>행사 보기 ↗</a>
        <button onClick={()=>select("")}>선택 해제</button></>}
    </div>}
    <div className={s.grid} id="apply">{shown.map(m=>{
      const meeting=events.find(e=>e.state!=="past"&&e.mentors.includes(m.slug));
      return <article key={m.slug} className={s.mentor}>
        <Profile m={m}/>
        {meeting&&<Link className={s.meet} href={meeting.href}>{meeting.name} →</Link>}
        <div>
          <Link prefetch={false} href={`/mentoring/mentors/${m.slug}`}>프로필 보기</Link>
          <Link prefetch={false} href={`/mentoring/mentors/${m.slug}/inquiry`}>상담 신청</Link>
        </div>
      </article>;
    })}</div>
    {!shown.length&&<p>검색 조건에 맞는 멘토가 없습니다.</p>}
  </section>;
}
