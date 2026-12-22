import { teamKey } from "@/lib/mentoring/config";
import { memberSession } from "@/lib/mentoring/member";
import { ownerOf } from "@/lib/mentoring/member-plaza";
import { publicExperts } from "@/lib/mentoring/project-pool";
import { getStore } from "@/lib/mentoring/store";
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
    phase, members, updated:assignment?.at, update:members.length?assignment?.update:undefined,
  };
}

export type MyProject=ReturnType<typeof view>;

export async function GET(){
  try {
    const session=await memberSession();
    if(!session) return reply({error:"login"},401);
    const store=getStore();
    if(!store) return reply({error:"storage"},503);
    const owner=ownerOf(session.identity);
    // 이메일 인증으로 로그인한 기업·기관만 계정 정보가 없던 의뢰를 조회할 수 있다.
    const role=session.member.role;
    const email=session.email&&(role==="company"||role==="org") ? teamKey(session.email) : null;
    const rows=await store.listRequesterProjects(owner,email);
    const mine=rows.filter(q=>q.kind==="project"&&!q.details?.event&&
      (q.details?.requester!=null ? q.details.requester===owner : !!email && teamKey(q.email)===email));
    const pool=mine.some(q=>q.details?.assignment?.members.length) ? await publicExperts() : [];
    return reply({projects:mine.sort((a,b)=>b.created_at.localeCompare(a.created_at)).map(q=>view(q,pool))});
  } catch {
    return reply({error:"load"},503);
  }
}
