import { PROJECT_PHASES, type ProjectAssignment } from "./inquiries";
import type { ProjectMailJob } from "./mailQueue";
import type { ProjectQuote } from "./quote";

// 팀원 순서만 바뀐 저장과 같은 내용의 재제출은 변경으로 세지 않는다.
export function withNotice(previous:ProjectAssignment|undefined,next:ProjectAssignment):ProjectAssignment|null {
  const old=previous?.members??[];
  const crew=next.members;
  const changed=old[0]!==crew[0] || old.length!==crew.length || crew.some(id=>!old.includes(id));
  if(!changed && (!crew.length || ((previous?.phase??PROJECT_PHASES[0])===(next.phase??PROJECT_PHASES[0]) &&
    (previous?.update??"")===(next.update??"")))) return null;
  const change=!crew.length?"released":!old.length?"assigned":changed?"changed":"progress";
  const since:Record<string,number>={};
  for(const id of crew){
    const retained=old.includes(id) && (id===old[0])===(id===crew[0]);
    // 기능 적용 전에 이미 맡고 있던 역할에는 소급 발송하지 않는다.
    since[id]=retained ? previous?.notice?.since[id]??0 : next.version;
  }
  return {...next,notice:{change,since}};
}

/** 견적 메일은 차수마다 도착 안내 한 통, 답변 안내 한 통이다 */
export function quoteAlert(id:string,{no}:Pick<ProjectQuote,"no">,quote:"sent"|"decided") {
  const job:ProjectMailJob={t:"project-notice",id,version:no,quote};
  return {job,key:["project",id,"quote",no,quote].join(":")};
}

export function projectAlerts(id:string,a?:ProjectAssignment) {
  if(!a?.notice) return [];
  const jobs:ProjectMailJob[]=[{t:"project-notice",id,version:a.version}];
  for(const member of a.members){
    const version=a.notice.since[member];
    if(version) jobs.push({t:"project-notice",id,version,member});
  }
  return jobs.map(job=>({job,key:["project",id,job.version,job.member??"requester"].join(":")}));
}
