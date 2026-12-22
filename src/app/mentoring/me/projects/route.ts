import { teamKey } from "@/lib/mentoring/config";
import { memberSession } from "@/lib/mentoring/member";
import { ownerOf } from "@/lib/mentoring/member-plaza";
import { publicExperts } from "@/lib/mentoring/project-pool";
import { getStore, mentorsReady } from "@/lib/mentoring/store";
import { deliverSoon } from "@/lib/mentoring/deliver-soon";
import { inquiryId } from "@/lib/mentoring/inquiry-form";
import { queueQuoteMail } from "@/lib/mentoring/mails/project";
import { pushToMentor } from "@/lib/mentoring/push";
import { krw, QUOTE_REQUEST_LIMIT, quoteExpired, quoteTotal, quoteView, type ProjectQuote } from "@/lib/mentoring/quote";
import { syncDeal } from "@/lib/mentoring/quote-deal";
import { rateLimiter } from "@/lib/site/rate-limit";
import { after } from "next/server";
import type { RequesterProject } from "@/lib/mentoring/inquiries";
import type { Expert } from "@/lib/mentoring/project-match";

export const dynamic="force-dynamic";

function reply(data:unknown,status=200){
  return Response.json(data,{status,headers:{"Cache-Control":"private, no-store",Vary:"Cookie"}});
}

function view(q:RequesterProject,pool:Expert[]) {
  const d=q.details;
  const assignment=d?.assignment;
  const members=(assignment?.members??[]).map(slug=>{
    const mentor=pool.find(m=>m.slug===slug);
    return mentor ? {slug,name:mentor.name,photo:mentor.photo} : null;
  });
  // 문의함의 완료는 상담 처리 상태다. 프로젝트 완료는 관리자가 따로 확정한다.
  const phase=members.length ? assignment?.phase??"팀 배정" : assignment?"재배정 대기"
    : q.status==="done"?"문의 처리 완료":q.status==="reviewed"?"검토 중":"접수";
  return {
    id:q.id, submitted:q.created_at, message:q.message,
    stage:d?.stage, topics:d?.topics??[], mode:d?.mode,
    link:d?.link&&/^https?:\/\/\S+$/i.test(d.link)?d.link:undefined,
    quote:quoteView(d?.quote),
    phase, members, updated:assignment?.at, update:members.length?assignment?.update:undefined,
  };
}

export type MyProject=ReturnType<typeof view>;

type Session=NonNullable<Awaited<ReturnType<typeof memberSession>>>;
/** 의뢰의 주인: 접수한 계정, 또는 로그인 전에 접수했다면 이메일 인증으로 로그인한 같은 주소의 기업·기관 */
function requester(session:Session) {
  const owner=ownerOf(session.identity);
  const role=session.member.role;
  const email=session.email&&(role==="company"||role==="org") ? teamKey(session.email) : null;
  const owns=(q:Pick<RequesterProject,"email"|"details">)=>
    q.details?.requester!=null ? q.details.requester===owner : !!email && teamKey(q.email)===email;
  return {owner,email,owns};
}

export async function GET(){
  try {
    const session=await memberSession();
    if(!session) return reply({error:"login"},401);
    const store=getStore();
    if(!store) return reply({error:"storage"},503);
    const {owner,email,owns}=requester(session);
    const rows=await store.listRequesterProjects(owner,email);
    const mine=rows.filter(q=>q.kind==="project"&&!q.details?.event&&owns(q));
    const pool=mine.some(q=>q.details?.assignment?.members.length) ? await publicExperts() : [];
    return reply({projects:mine.sort((a,b)=>b.created_at.localeCompare(a.created_at)).map(q=>view(q,pool))});
  } catch {
    return reply({error:"load"},503);
  }
}

const decisions=rateLimiter(10*60_000);
const MAX_DECISIONS=30;

/** 의뢰인의 견적 답변: 승인(approve) 또는 수정 요청(changes) */
export async function POST(request:Request){
  const origin=request.headers.get("origin");
  const host=request.headers.get("host")??new URL(request.url).host;
  const site=request.headers.get("sec-fetch-site");
  if(!request.headers.get("content-type")?.startsWith("application/json")||(site&&site!=="same-origin")||
     (origin!=="https://"+host && !(process.env.NODE_ENV!=="production"&&origin==="http://"+host)))
    return reply({error:"origin"},403);
  const body=await request.json().catch(()=>null);
  const text=typeof body?.request==="string"?body.request.trim():"";
  const approve=body?.action==="approve";
  if(typeof body?.id!=="string"||!inquiryId.test(body.id)||!Number.isSafeInteger(body.version)||
     (!approve&&body.action!=="changes")||(!approve&&(!text||text.length>QUOTE_REQUEST_LIMIT)))
    return reply({error:"input"},400);
  try {
    const session=await memberSession();
    if(!session) return reply({error:"login"},401);
    const {owner,owns}=requester(session);
    if(decisions(owner,MAX_DECISIONS)) return reply({error:"busy"},429);
    const store=getStore();
    if(!store) return reply({error:"storage"},503);
    const q=await store.getProjectForMail(body.id);
    if(!q||!owns(q)) return reply({error:"missing"},404);
    const prev=q.details?.quote;
    // 화면에서 본 바로 그 견적에만 답할 수 있다.
    if(prev?.status!=="sent"||prev.version!==body.version) return reply({error:"changed"},409);
    if(approve&&quoteExpired(prev)) return reply({error:"expired"},409);
    const quote:ProjectQuote={...prev,version:prev.version+1,status:approve?"approved":"changes",
      decidedAt:new Date().toISOString(),decidedBy:session.member.name||"의뢰인",...(approve?{}:{request:text})};
    if(!(await store.saveProjectQuote(q.id,quote))) return reply({error:"changed"},409);
    // 답변은 저장됐다. 아래 알림과 영업 보드는 실패해도 의뢰인에게 오류로 보이지 않는다.
    const saved={...q,details:{...q.details,quote}};
    await mentorsReady();
    const [mail,deal]=await Promise.allSettled([queueQuoteMail(store,saved),syncDeal(store,saved,quote)]);
    if(mail.status==="fulfilled"&&mail.value) deliverSoon(mail.value.ids,q.mentor);
    else console.error("[quote notice] 운영 담당자 메일을 등록하지 못했습니다.",q.id);
    if(deal.status==="rejected") console.error("[quote deal]",deal.reason);
    after(()=>pushToMentor(q.mentor,{
      title:approve?"견적 승인":"견적 수정 요청",
      body:"프로젝트 의뢰 #"+q.id.slice(0,8)+" · "+krw(quoteTotal(quote).total),
      url:"/mentoring/site?tab=projects",tag:"quote-"+q.id,
    }));
    return reply({quote:quoteView(quote)});
  } catch(e) {
    console.error("[quote decision]",e);
    return reply({error:"write"},503);
  }
}
