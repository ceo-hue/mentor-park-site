"use client";

import { Constellation } from "@/components/ui/toggles/Constellation";
import { Satellite } from "@/components/ui/toggles/Satellite";
import { Saturn } from "@/components/ui/toggles/Marks";
import fx from "@/components/ui/toggles/toggles.module.css";
import { useActionState, useState } from "react";
import { PROJECT_PHASES, PROJECT_UPDATE_LIMIT, INQUIRY_STATUS_LABEL, type MentoringInquiry } from "@/lib/mentoring/inquiries";
import { recommend, type Expert } from "@/lib/mentoring/project-match";
import { useRouter } from "next/navigation";
import { projectAlerts } from "@/lib/mentoring/project-alerts";
import { QUEUE_STATUS_LABEL, type QueueStatus } from "@/lib/mentoring/mailQueue";
import { QUOTE_STATUS_LABEL } from "@/lib/mentoring/quote";
import { assignTeam, repairProjectMail } from "./project-actions";
import { QuoteBoard } from "./QuoteBoard";

const input="min-h-11 rounded-xl border border-ink/15 bg-white px-3 text-sm";
const date=new Intl.DateTimeFormat("ko-KR",{timeZone:"Asia/Seoul",year:"numeric",month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"});
const status=(q:MentoringInquiry)=>q.details?.assignment?.members.length?"배정 완료":"미배정";

type MailInfo={states:Record<string,QueueStatus>|null;noEmail:string[]};
export function AssignmentBoard({requests,pool,noEmail,states,mailReady}:MailInfo & {requests:MentoringInquiry[];pool:Expert[];mailReady:boolean}) {
  const [filter,setFilter]=useState("전체");
  const [query,setQuery]=useState("");
  const labels=["전체","미배정","배정 완료"];
  const name=(id:string)=>pool.find(m=>m.slug===id)?.name??"현재 비공개";
  const rows=requests.filter(q=>{
    const d=q.details;
    return (filter==="전체"||status(q)===filter)&&
      [q.name,q.organization,q.id,d?.mode,...(d?.topics??[]),...(d?.assignment?.members.map(name)??[])].join(" ").toLowerCase().includes(query.trim().toLowerCase());
  });
  return <section className="mt-6 grid gap-4">
    <div>
      <h2 className="text-xl font-black">프로젝트 의뢰</h2>
      <p className="mt-1 text-sm text-mute">의뢰를 열고 담당 멘토 한 명과 함께할 팀원을 선택하세요. 배정은 저장 후 멘토 문의함에 반영됩니다.</p>
    </div>
    {!mailReady&&<p role="alert" className="text-sm text-amber-900">메일 발송 설정이 꺼져 있습니다. 알림은 대기열에 등록되며 설정을 마친 뒤 발송됩니다.</p>}
    <div className="relative flex flex-wrap items-center gap-2">
      {labels.map(label=><button key={label} type="button" aria-pressed={filter===label} onClick={()=>setFilter(label)}
        className="rounded-full border border-ink/10 bg-white px-3 py-2 text-sm font-bold aria-pressed:bg-planet-ink aria-pressed:text-white">
        {label} {requests.filter(q=>label==="전체"||status(q)===label).length}
      </button>)}
      <Satellite at={filter} track tone="#f5a524"/>
      <input className={input+" ml-auto w-full sm:w-72"} type="search" aria-label="의뢰 검색" placeholder="이름, 기업, 분야, 협업 방식, 멘토" value={query} onChange={e=>setQuery(e.target.value)}/>
    </div>
    {!rows.length&&<p className="rounded-2xl bg-white py-12 text-center text-sm text-mute">{requests.length?"검색 조건에 맞는 의뢰가 없습니다.":"접수된 프로젝트 의뢰가 없습니다."}</p>}
    {rows.map(q=>{
      const d=q.details, members=d?.assignment?.members??[];
      return <details key={q.id} className="min-w-0 overflow-hidden rounded-2xl border border-ink/10 bg-white">
        <summary className="flex cursor-pointer list-none flex-wrap [&::-webkit-details-marker]:hidden items-center gap-x-4 gap-y-2 p-4 text-sm sm:p-5">
          <span className={"rounded-full px-3 py-1 text-xs font-bold "+(members.length?"bg-sky-1 text-planet-ink":"bg-amber-50 text-amber-900")}>{members.length ? d?.assignment?.phase??status(q) : status(q)}</span>
          <span className="min-w-0 flex-1 basis-52 wrap-anywhere">
            <strong className="text-base">{q.name} {q.organization&&"· "+q.organization}</strong>
            <span className="mt-1 block text-mute">{d?.mode??"방식 미정"} · {d?.topics?.join(", ")||"분야 미정"}</span>
          </span>
          {d?.quote&&<span className={"rounded-full px-3 py-1 text-xs font-bold "+(d.quote.status==="changes"?"bg-amber-50 text-amber-900":d.quote.status==="approved"?"bg-emerald-50 text-emerald-800":"bg-ink/5 text-mute")}>견적 {d.quote.status==="sent"?"답변 대기":QUOTE_STATUS_LABEL[d.quote.status]}</span>}
          <span className="font-semibold text-planet-ink">{members.length?name(members[0])+" 멘토"+(members.length>1?" 외 "+(members.length-1)+"명":""):"담당자 선택"}</span>
          <span className="text-xs text-mute">{date.format(new Date(q.created_at))}</span><Saturn size={22}/>
        </summary>
        <div className="grid min-w-0 gap-5 border-t border-ink/10 p-4 sm:p-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <div className="min-w-0 text-sm leading-relaxed wrap-anywhere">
            <p className="mb-2 text-xs font-bold text-mute">#{q.id.slice(0,8)} · {INQUIRY_STATUS_LABEL[q.status]}</p>
            <p className="font-black">{d?.stage} {d?.mode&&" · "+d.mode}</p>
            <p className="my-3 whitespace-pre-wrap">{q.message}</p>
            <div className="grid justify-items-start gap-2 font-semibold text-planet-ink">
              <a href={"mailto:"+q.email}>{q.email}</a>
              <a href={"tel:"+q.phone.replace(/[^+0-9]/g,"")}>{q.phone}</a>
              {d?.link&&/^https?:\/\//i.test(d.link)&&<a className="underline" href={d.link} rel="noreferrer" target="_blank">참고 자료 열기 ↗</a>}
              <a href={"/mentoring/admin?mentor="+encodeURIComponent(q.mentor)+"&tab=inquiries"}>원본 문의함 열기 →</a>
            </div>
            {d?.assignment&&<div role="status" className="mt-5 rounded-xl bg-sky-0 p-4">
              <strong>{members.length?"현재 배정":"배정 해제"}</strong>
              {!!members.length&&<p>담당 멘토　{name(members[0])}</p>}
              {members.length>1&&<p>프로젝트팀　{members.slice(1).map(name).join(", ")}</p>}
              <p className="mt-1 text-xs text-mute">{date.format(new Date(d.assignment.at))} 저장</p>
              {d.assignment.notice&&<MailStatus q={q} states={states} name={name} noEmail={noEmail}/>}
            </div>}
          </div>
          <TeamEditor key={d?.assignment?.version??0} q={q} pool={pool} noEmail={noEmail}/>
          <QuoteBoard key={"quote"+(d?.quote?.version??0)} q={q} states={states}/>
        </div>
      </details>;
    })}
  </section>;
}

function MailStatus({q,states,name,noEmail}:MailInfo & {q:MentoringInquiry;name:(id:string)=>string}) {
  const router=useRouter();
  const [result,repair,busy]=useActionState(repairProjectMail,{});
  const a=q.details!.assignment!;
  const alerts=projectAlerts(q.id,a);
  return <div className="mt-3 grid gap-2 border-t border-ink/10 pt-3 text-xs">
    <div className="flex items-center justify-between">
      <strong>안내메일</strong>
      <button type="button" onClick={()=>router.refresh()} className="font-bold text-planet-ink">상태 새로고침</button>
    </div>
    {!states?<p>메일 대기열을 확인할 수 없습니다.</p>:alerts.map(({job,key})=>{
      const status=states[key];
      const text=status?QUEUE_STATUS_LABEL[status]:job.member&&noEmail.includes(job.member)?"수신 주소 없음":"미등록";
      return <div className="flex flex-wrap justify-between gap-1" key={key}>
        <span>{job.member?name(job.member)+" · 배정 알림":"의뢰인 · 변경 안내"}</span>
        <b className={!status||status==="failed"?"text-amber-900":"text-planet-ink"}>{text}</b>
      </div>;
    })}
    {states&&alerts.some(({key})=>!states[key])&&<form action={repair}>
      <input type="hidden" name="id" value={q.id}/>
      <input type="hidden" name="version" value={a.version}/>
      <button disabled={busy} className="rounded-full border border-ink/15 bg-white px-3 py-2 font-bold">{busy?"등록 중…":"누락된 알림 등록"}</button>
      {result.error||result.message?<p className="mt-1">{result.error||result.message}</p>:null}
    </form>}
    <a className="font-semibold text-planet-ink" href={"/mentoring/admin?mentor="+encodeURIComponent(q.mentor)+"&tab=mail"}>발송 기록 및 재예약 →</a>
  </div>;
}

function TeamEditor({q,pool,noEmail}:{q:MentoringInquiry;pool:Expert[];noEmail:string[]}) {
  const d=q.details;
  const assigned=d?.assignment?.members??[];
  const [lead,setLead]=useState(assigned[0]??"");
  const [team,setTeam]=useState(assigned.slice(1));
  const [release,setRelease]=useState(false);
  const initialPhase=d?.assignment?.phase??PROJECT_PHASES[0];
  const [phase,setPhase]=useState<string>(initialPhase);
  const [update,setUpdate]=useState(d?.assignment?.update??"");
  const progressChanged=phase!==initialPhase||update.trim()!==(d?.assignment?.update??"");
  const [state,action,pending]=useActionState(assignTeam,{});
  const suggestions=recommend(pool,d?.topics??[],d?.mode);
  const intake=d?.recommendations;
  const changedList=intake?.length && intake.join(",")!==suggestions.map(s=>s.expert.slug).join(",");
  const changed=lead!==(assigned[0]??"")||team.length!==assigned.length-1||team.some(id=>!assigned.slice(1).includes(id));
  const unavailable=assigned.filter(id=>!pool.some(m=>m.slug===id));
  const choose=(id:string)=>{
    setLead(id);
    setTeam(prev=>prev.filter(item=>item!==id&&pool.some(m=>m.slug===item)));
    setRelease(false);
  };
  return <form action={action} className="grid min-w-0 content-start gap-4 text-sm">
    <input type="hidden" name="id" value={q.id}/>
    <input type="hidden" name="version" value={d?.assignment?.version??0}/>
    <fieldset disabled={pending||release} className="grid min-w-0 gap-3">
      <legend className="mb-2 font-black">추천 전문가</legend>
      {!!changedList&&<p className="text-xs text-mute">접수 당시 추천한 멘토는 {intake.map(id=>pool.find(m=>m.slug===id)?.name??"현재 비공개").join(", ")}입니다. 아래는 현재 공개된 프로필 기준입니다.</p>}
      <div className="grid gap-2 sm:grid-cols-3">
        {suggestions.map(({expert,reason})=><button key={expert.slug} type="button" aria-pressed={lead===expert.slug} onClick={()=>choose(expert.slug)}
          className="rounded-xl border border-ink/10 p-3 text-left hover:border-planet-ink aria-pressed:border-planet-ink aria-pressed:bg-sky-1">
          <strong>{expert.name}</strong><span className="mt-1 block text-xs leading-relaxed text-mute">{reason}</span>
          <span className="mt-2 block text-xs font-bold text-planet-ink">{lead===expert.slug?"담당 선택됨":"담당으로 선택"}</span>
        </button>)}
      </div>
      {!suggestions.length&&<p className="text-mute">일치하는 전문 분야가 없습니다. 직접 선택해 주세요.</p>}
      {!!unavailable.length&&<p role="alert" className="text-amber-900">비공개로 변경된 멘토가 있습니다. 담당자를 다시 선택하면 배정 명단에서 제외됩니다.</p>}
      <label className="grid gap-1.5 font-bold">담당 멘토
        <select className={input+" w-full"} name="lead" required value={lead} onChange={e=>choose(e.target.value)}>
          <option value="">담당 멘토 한 명 선택</option>
          {pool.map(m=><option value={m.slug} key={m.slug}>{m.name} · {m.tags[0]}</option>)}
        </select>
      </label>
      <fieldset>
        <legend className="mb-2 font-bold">프로젝트팀 {team.length}명 <span className="font-normal text-mute">선택 사항 · 여러 명 선택 가능</span></legend>
        <div className={"flex flex-wrap gap-1.5 "+fx.sky}>
          {pool.filter(m=>m.slug!==lead).map(m=><label key={m.slug} className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-ink/15 px-3 py-2 font-semibold has-checked:border-planet-ink has-checked:bg-sky-1">
            <input type="checkbox" name="team" value={m.slug} checked={team.includes(m.slug)} onChange={e=>setTeam(e.target.checked?[...team,m.slug]:team.filter(id=>id!==m.slug))} className="accent-planet-ink"/>{m.name}
          </label>)}
          <Constellation/>
        </div>
      </fieldset>
      <div className="grid gap-3 rounded-xl bg-sky-0 p-4">
        <label className="grid gap-2 font-bold">프로젝트 진행 단계
          <select className={input} name="phase" value={phase} onChange={e=>setPhase(e.target.value)}>
            {PROJECT_PHASES.map(item=><option key={item}>{item}</option>)}
          </select>
        </label>
        <label className="grid gap-2 font-bold">의뢰인에게 공개할 안내 (선택)
          <textarea name="update" rows={3} className={input+" py-3 font-normal"} value={update}
            maxLength={PROJECT_UPDATE_LIMIT} onChange={e=>setUpdate(e.target.value)} placeholder="다음 일정이나 준비할 자료를 안내해 주세요."/>
        </label>
        <p className="text-xs leading-relaxed text-mute">저장하면 의뢰인의 ‘내 의뢰’에 담당자, 진행 단계와 이 안내가 표시됩니다. 내부 메모는 원본 문의함에 남겨 주세요.</p>
      </div>
    </fieldset>
    <p className="text-xs leading-relaxed text-mute">저장하면 의뢰인에게 배정과 진행상황 변경을 메일로 안내합니다. 멘토에게는 처음 배정되거나 역할이 바뀔 때만 보냅니다.</p>
    {!release&&[lead,...team].some(id=>noEmail.includes(id))&&<p className="text-xs text-amber-900">
      {[lead,...team].filter(id=>noEmail.includes(id)).map(id=>pool.find(m=>m.slug===id)?.name).join(", ")} 멘토의 수신 주소가 없습니다. 멘토 채널에 이메일을 등록한 뒤 누락된 알림을 등록해 주세요.
    </p>}
    {release&&<p className="font-bold text-red-800">배정을 해제하고 공개 안내를 지울까요? 의뢰인에게는 ‘재배정 대기’로 표시되며 의뢰 원문은 그대로 남습니다.</p>}
    <div className="flex flex-wrap gap-2">
      <button disabled={pending||(!release&&(!lead||(!changed&&!progressChanged)))} name="intent" value={release?"release":"save"}
        className="rounded-full bg-planet-ink px-5 py-3 font-bold text-white disabled:opacity-45">{pending?"저장 중…":release?"해제 확정":changed?"배정 저장":"진행상황 저장"}</button>
      {!!assigned.length&&<button type="button" disabled={pending} className="px-3 font-semibold text-red-800" onClick={()=>setRelease(!release)}>{release?"취소":"배정 해제"}</button>}
    </div>
    {state.error&&<p role="alert" className="font-bold text-red-800">{state.error}</p>}
    {state.message&&<p role="status" className="font-bold text-emerald-800">{state.message}</p>}
  </form>;
}
