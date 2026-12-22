"use server";

import { after } from "next/server";
import { queueProjectMail } from "@/lib/mentoring/mails/project";
import { mailEnabled } from "@/lib/mentoring/mails/send";
import { deliverNow } from "@/lib/mentoring/mailWorker";
import { withNotice } from "@/lib/mentoring/project-alerts";
import type { AnyStore } from "@/lib/mentoring/store";
import type { ProjectMailRecord } from "@/lib/mentoring/inquiries";
import { revalidatePath } from "next/cache";
import { siteAdminAccess } from "@/lib/mentoring/auth";
import { PROJECT_PHASES, PROJECT_UPDATE_LIMIT } from "@/lib/mentoring/inquiries";
import { inquiryId } from "@/lib/mentoring/inquiry-form";
import { projectPool } from "@/lib/mentoring/project-pool";
import { getStore, mentorsReady } from "@/lib/mentoring/store";
import { settingsOf } from "@/lib/site/overrides";

export type AssignmentResult = {error?:string; message?:string};

// 대기열 등록까지 마친 뒤 응답한다. 실제 발송은 응답 후 처리하며 정기 작업도 같은 대기열을 사용한다.
async function notify(store:AnyStore,q:ProjectMailRecord,repair=false) {
  const {ids,missing}=await queueProjectMail(store,q,repair);
  if(ids.length && mailEnabled()) after(async()=>{
    for(const id of ids) {
      try { await deliverNow(id,q.mentor); }
      catch { console.error("[project notice] 대기열 확인 필요",id); }
    }
  });
  revalidatePath("/mentoring/site");
  revalidatePath("/mentoring/admin");
  return missing;
}

export async function repairProjectMail(_:AssignmentResult, form:FormData):Promise<AssignmentResult>{
  if(!(await siteAdminAccess())) return {error:"사이트 관리자만 처리할 수 있습니다."};
  const store=getStore();
  const id=String(form.get("id")??"");
  if(!store||!inquiryId.test(id)) return {error:"의뢰를 확인할 수 없습니다."};
  try {
    const [q]=await Promise.all([store.getProjectForMail(id),mentorsReady()]);
    if(!q?.details?.assignment?.notice||String(q.details.assignment.version)!==form.get("version"))
      return {error:"새로고침 후 다시 확인해 주세요."};
    const missing=await notify(store,q,true);
    return missing?{error:"등록하지 못한 알림이 있습니다. 수신 주소와 메일 설정을 확인해 주세요."}:{message:"누락된 알림을 등록했습니다."};
  } catch {
    return {error:"알림을 등록하지 못했습니다. 잠시 후 다시 시도해 주세요."};
  }
}

export async function assignTeam(_:AssignmentResult, form:FormData):Promise<AssignmentResult> {
  if (!(await siteAdminAccess())) return {error:"사이트 관리자만 배정할 수 있습니다."};
  const id=String(form.get("id")??"");
  const revision=String(form.get("version")??"");
  const version=Number(revision);
  const lead=String(form.get("lead")??"");
  const team=form.getAll("team").map(String);
  const intent=form.get("intent");
  const release=intent==="release";
  if(!inquiryId.test(id)||!/^(0|[1-9][0-9]*)$/.test(revision)||!Number.isSafeInteger(version+1)||(!release && intent!=="save"))
    return {error:"의뢰 정보를 다시 확인해 주세요."};
  if(release && !version) return {error:"아직 배정하지 않은 의뢰입니다."};
  if(!release && (!lead || form.getAll("lead").length!==1)) return {error:"담당 멘토를 선택해 주세요."};
  const phase=PROJECT_PHASES.find(item=>item===(form.get("phase")??PROJECT_PHASES[0]));
  const update=String(form.get("update")??"").trim();
  if(!release && (!phase || update.length>PROJECT_UPDATE_LIMIT))
    return {error:"진행 단계와 의뢰인에게 보낼 안내를 확인해 주세요."};
  const store=getStore();
  if(!store) return {error:"저장소가 연결되지 않았습니다."};
  const members=release?[]:[lead,...team];
  try {
    if(!release){
      const [overrides]=await Promise.all([store.listSiteOverrides(), mentorsReady()]);
      const pool=projectPool(settingsOf(overrides));
      if(new Set(members).size!==members.length || members.some(slug=>!pool.some(m=>m.slug===slug)))
        return {error:"중복되거나 현재 배정할 수 없는 멘토가 있습니다. 명단을 다시 확인해 주세요."};
    }
    const q=await store.getProjectForMail(id);
    if(!q || (q.details?.assignment?.version??0)!==version)
      return {error:"의뢰가 변경되었거나 존재하지 않습니다. 새로고침 후 배정을 확인해 주세요."};
    const assignment=withNotice(q.details?.assignment,{members,version:version+1,at:new Date().toISOString(),
      ...(!release && phase!==PROJECT_PHASES[0]?{phase}:{}),
      ...(!release && update?{update}:{}),
    });
    if(!assignment) return {message:"변경된 내용이 없습니다."};
    const saved=await store.assignProjectInquiry(id,assignment);
    if(!saved) return {error:"의뢰가 변경되었거나 존재하지 않습니다. 새로고침 후 배정을 확인해 주세요."};
    try {
      const missing=await notify(store,{...q,details:{...q.details,assignment}});
      if(missing) return {message:"저장했습니다. 등록되지 않은 알림을 확인해 주세요."};
    } catch {
      revalidatePath("/mentoring/site");
      revalidatePath("/mentoring/admin");
      return {message:"저장했습니다. 메일 상태를 확인해 주세요."};
    }
  } catch {
    return {error:"배정을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요."};
  }
  return {message:release?"배정을 해제했습니다.":"배정을 저장했습니다."};
}
