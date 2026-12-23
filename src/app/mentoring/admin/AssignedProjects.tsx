import { Orb } from "@/components/ui/Orb";
import Link from "next/link";
import { findMentor } from "@/content/mentors";
import { teamBrief } from "@/lib/mentoring/project-match";
import { INQUIRY_STATUS_LABEL } from "@/lib/mentoring/inquiries";
import type { Store } from "@/lib/mentoring/stores/shared";

export async function AssignedProjects({store,slug,admin}:{store:Store;slug:string;admin:boolean}) {
  const rows=await store.listAssignedProjects(slug).catch(()=>null);
  const briefs=rows?.flatMap(q=>teamBrief(q,slug)??[]);
  if(!admin && briefs?.length===0) return null;
  return <section className="mb-6 grid gap-3 rounded-2xl border border-ink/10 bg-sky-0 p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="font-black">배정된 사업개발 프로젝트 {briefs?.length}</h2>
      {admin&&<Link className="text-sm font-bold text-planet-ink" href="/mentoring/site?tab=projects">프로젝트 의뢰 관리<Orb small /></Link>}
    </div>
    {!briefs&&<p role="alert">배정 정보를 불러오지 못했습니다.</p>}
    {briefs?.map(b=><article className="rounded-xl bg-white p-4 text-sm" key={b.id}>
      <p className="font-bold text-planet-ink">{b.role} · {b.mode??"협업 방식 협의"} · {INQUIRY_STATUS_LABEL[b.status]} · #{b.id.slice(0,8)}</p>
      <h3 className="my-2 text-base font-black">{b.topics.join(" · ")||"사업개발"} {b.stage&&" / "+b.stage}</h3>
      <p>담당 멘토 {findMentor(b.members[0])?.name??"운영팀 확인 필요"}</p>
      {b.members.length>1&&<p>프로젝트팀 {b.members.slice(1).map(id=>findMentor(id)?.name).filter(Boolean).join(", ")}</p>}
    </article>)}
  </section>;
}
