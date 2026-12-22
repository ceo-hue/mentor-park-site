import { randomUUID } from "node:crypto";
import { findMentor } from "@/content/mentors";
import { mentorLoginEmail } from "../auth";
import { teamKey } from "../config";
import { PROJECT_PHASES, type ProjectMailRecord } from "../inquiries";
import type { ProjectMailJob } from "../mailQueue";
import { projectAlerts, quoteAlert } from "../project-alerts";
import { krw, quoteExpired, quoteTotal } from "../quote";
import { projectPool } from "../project-pool";
import { mentorsReady, type AnyStore } from "../store";
import { settingsOf } from "@/lib/site/overrides";
import { dateLabel } from "../config";
import { brandSubject, button, esc, infoCard, noteBox, wrap } from "./layout";
import { paragraphs } from "./compose";

const titles={
  assigned:"프로젝트 담당자가 배정되었습니다",
  changed:"프로젝트 담당자가 변경되었습니다",
  progress:"프로젝트 진행상황이 변경되었습니다",
  released:"프로젝트 담당자를 다시 배정할 예정입니다",
};
function role(crew:string[],slug:string){
  return crew[0]===slug?"담당 멘토":"프로젝트팀 팀원";
}

// 공용 수신함으로 대체하지 않는다. 채널에 등록된 개인 로그인 주소만 사용한다.
export function recipient(emailAddress:string,member?:string) {
  const mentor=member?findMentor(member):null;
  const email=member ? mentor&&mentorLoginEmail(mentor) : teamKey(emailAddress);
  return email && email.length<=200 && /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(email) ? email : null;
}

function title(q:ProjectMailRecord,member?:string){
  const a=q.details!.assignment!;
  if(!member) return titles[a.notice!.change];
  return a.members[0]===member?"사업개발 프로젝트 담당 멘토로 배정되었습니다":"사업개발 프로젝트팀에 합류하셨습니다";
}

export async function queueProjectMail(store:AnyStore,q:ProjectMailRecord,repair=false) {
  const a=q.details?.assignment;
  const jobs=projectAlerts(q.id,a).filter(({job})=>repair||job.version===a?.version);
  const results=await Promise.allSettled(jobs.map(async({job,key})=>{
    const to=recipient(q.email,job.member);
    if(!to) return null;
    const id=randomUUID();
    const added=await store.enqueueMail({
      id,mentor:q.mentor,source:"notice",label:"프로젝트 #"+q.id.slice(0,8)+" · "+(job.member?role(a!.members,job.member):"의뢰인"),
      to_email:to,subject:brandSubject(title(q,job.member)),html:"",attachments:[],reply_to:"",
      send_at:new Date().toISOString(),effects:[],job,dedupe:key,batch:null,
    });
    return added?id:false;
  }));
  return {
    ids:results.flatMap(r=>r.status==="fulfilled"&&r.value?[r.value]:[]),
    missing:results.filter(r=>r.status==="rejected"||r.value===null).length,
  };
}

const quoteTitles={
  sent:"견적서가 도착했습니다",
  approved:"의뢰인이 견적을 승인했습니다",
  changes:"의뢰인이 견적 수정을 요청했습니다",
};

/** 견적 도착은 의뢰인에게, 승인·수정 요청은 의뢰를 맡은 운영 담당자에게 보낸다. 수신 주소가 없으면 null */
export async function queueQuoteMail(store:AnyStore,q:ProjectMailRecord):Promise<{ids:string[]}|null> {
  const quote=q.details?.quote;
  if(!quote||quote.status==="withdrawn") return {ids:[]};
  const {job,key}=quoteAlert(q.id,quote,quote.status==="sent"?"sent":"decided");
  const to=recipient(q.email,job.quote==="decided"?q.mentor:undefined);
  if(!to) return null;
  const id=randomUUID();
  const added=await store.enqueueMail({
    id,mentor:q.mentor,source:"notice",label:"프로젝트 #"+q.id.slice(0,8)+" · "+(job.quote==="sent"?"견적 안내":"견적 답변"),
    to_email:to,subject:brandSubject(quoteTitles[quote.status]),html:"",attachments:[],reply_to:"",
    send_at:new Date().toISOString(),effects:[],job,dedupe:key,batch:null,
  });
  return {ids:added?[id]:[]};
}

function planQuoteMail(q:ProjectMailRecord|null,job:ProjectMailJob,to:string,site:string):{cancel:string}|{html:string;subject:string} {
  const quote=q?.details?.quote;
  const status=quote?.status;
  if(!q||!quote||!status||status==="withdrawn"||quote.no!==job.version||(status==="sent")!==(job.quote==="sent")||quoteExpired(quote))
    return {cancel:"견적이 바뀌었거나 회수되었습니다."};
  const client=job.quote==="sent";
  if(recipient(q.email,client?undefined:q.mentor)!==teamKey(to)) return {cancel:"수신 주소가 변경되었습니다."};
  const {supply,tax,total}=quoteTotal(quote);
  const summary=infoCard([
    ["의뢰 번호",esc("#"+q.id.slice(0,8))],
    ["관심 분야",esc(q.details?.topics?.join(" · ")||"사업개발")],
    ["견적 금액",esc(krw(total))],
    ["공급가액",esc(krw(supply)+(tax?" · 부가세 "+krw(tax):" · 부가세 없음"))],
    ["유효기간",client?esc(dateLabel(quote.valid)+"까지"):""],
  ]);
  const text=client?"내 워크스페이스에서 항목을 확인하고 승인하거나 수정을 요청해 주세요."
    :status==="approved"?"사이트 관리의 프로젝트 의뢰에서 확인하고 계약을 준비해 주세요.":"요청 내용을 확인하고 견적을 고쳐 다시 보내 주세요.";
  const path=client?"/mentoring/login?next="+encodeURIComponent("/universe?tab=projects"):"/mentoring/site?tab=projects";
  const note=!client&&quote.request?noteBox(quote.request,"수정 요청"):"";
  return {
    subject:brandSubject(quoteTitles[status]),
    html:wrap(q,paragraphs(text,true)+summary+note+
      button(site+path,client?"견적 확인하기":"프로젝트 의뢰 열기"),
      {type:"internal",word:"QUOTE",title:quoteTitles[status],sub:"사업개발 프로젝트"}),
  };
}

// 재시도와 미리보기에도 저장 당시의 주소, 역할과 현재 상태를 다시 대조한다.
export async function planProjectMail(store:AnyStore,job:ProjectMailJob,to:string,site:string):Promise<{cancel:string}|{html:string;subject:string}> {
  const q=await store.getProjectForMail(job.id);
  if(job.quote){
    await mentorsReady();
    return planQuoteMail(q,job,to,site);
  }
  const d=q?.details;
  const a=d?.assignment;
  const target=job.member;
  if(!q || !d || !a?.notice || (target ? !a.members.includes(target)||a.notice.since[target]!==job.version : a.version!==job.version))
    return {cancel:"더 최근의 변경이 있거나 배정이 해제되었습니다."};
  const [overrides]=await Promise.all([store.listSiteOverrides(),mentorsReady()]);
  const pool=projectPool(settingsOf(overrides));
  if(recipient(q.email,target)!==teamKey(to) || (target&&!pool.some(m=>m.slug===target)))
    return {cancel:"수신 주소나 멘토 공개 설정이 변경되었습니다."};
  const name=(slug:string)=>pool.find(m=>m.slug===slug)?.name??"운영팀 확인 필요";
  const heading=title(q,target);
  const titleLine=target
    ? "문의함에서 담당 역할과 프로젝트팀을 확인해 주세요."
    : a.members.length?"내 워크스페이스에서 의뢰 내용과 진행상황을 확인할 수 있습니다.":"접수한 의뢰는 그대로 유지됩니다. 새 담당자가 정해지면 다시 안내드리겠습니다.";
  const detail:[string,string]=target?["담당 역할",role(a.members,target)]:["진행 단계",a.members.length?a.phase??PROJECT_PHASES[0]:"재배정 대기"];
  const summary=infoCard([
    ["의뢰 번호",esc("#"+q.id.slice(0,8))],
    ["관심 분야",esc(d.topics?.join(" · ")||"사업개발")],
    ["협업 방식",esc(d.mode??"협의 예정")],
    detail,
    ["담당 멘토",a.members.length?esc(name(a.members[0])):""],
    ["프로젝트팀",esc(a.members.slice(1).map(name).join(", "))],
  ]);
  const link=target ? "/mentoring/admin?mentor="+encodeURIComponent(target)+"&tab=inquiries"
    : "/mentoring/login?next="+encodeURIComponent("/universe?tab=projects");
  const update=!target&&a.members.length&&a.update?noteBox(a.update,"운영팀 안내"):"";
  const html=wrap(q,paragraphs(titleLine,true)+summary+update+button(site+link,target?"멘토 문의함 열기":"내 의뢰 확인하기"),
    {type:"internal",word:"PROJECT",title:heading,sub:"사업개발 프로젝트"});
  return {html,subject:brandSubject(heading)};
}
