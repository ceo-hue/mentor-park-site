import { mentorsReady, type AnyStore } from "@/lib/mentoring/store";
import { projectPool } from "@/lib/mentoring/project-pool";
import { settingsOf } from "@/lib/site/overrides";
import { mailEnabled } from "@/lib/mentoring/mails/send";
import { recipient } from "@/lib/mentoring/mails/project";
import { projectAlerts, quoteAlert } from "@/lib/mentoring/project-alerts";
import { AssignmentBoard } from "./AssignmentBoard";

export async function ProjectRequests({store}:{store:AnyStore}) {
  const [rows,overrides]=await Promise.all([
    store.listProjectInquiries().catch(()=>null),
    store.listSiteOverrides().catch(()=>null),
    mentorsReady(),
  ]);
  if(!rows||!overrides) return <p role="alert" className="my-6">프로젝트 의뢰 또는 멘토 공개 설정을 확인할 수 없습니다. 새로고침해 주세요.</p>;
  // 원본 문의함에만 있는 개인 메모와 과거 담당자의 기록은 브라우저에 전달하지 않는다.
  const requests=rows.map(({id,kind,mentor,created_at,name,organization,email,phone,message,status,details})=>{
    const {stage,topics,mode,link,assignment,recommendations,quote}=details??{};
    return {id,kind,mentor,created_at,name,organization,email,phone,message,status,
      details:{stage,topics,mode,link,assignment,recommendations,quote}};
  });
  const pool=projectPool(settingsOf(overrides));
  const keys=requests.flatMap(q=>[...projectAlerts(q.id,q.details.assignment).map(item=>item.key),
    ...(q.details.quote?[quoteAlert(q.id,q.details.quote,"sent").key]:[])]);
  const states=keys.length?await store.projectMailStates(keys).catch(()=>null):[];
  const noEmail=pool.filter(m=>!recipient("",m.slug)).map(m=>m.slug);
  return <AssignmentBoard requests={requests} pool={pool} noEmail={noEmail} mailReady={mailEnabled()}
    states={states&&Object.fromEntries(states.map(row=>[row.dedupe,row.status]))}/>;
}
