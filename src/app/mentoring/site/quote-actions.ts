"use server";

import { revalidatePath } from "next/cache";
import { siteAdminAccess } from "@/lib/mentoring/auth";
import { deliverSoon } from "@/lib/mentoring/deliver-soon";
import { inquiryId } from "@/lib/mentoring/inquiry-form";
import { queueQuoteMail } from "@/lib/mentoring/mails/project";
import { readQuote, sendQuote, type ProjectQuote } from "@/lib/mentoring/quote";
import { syncDeal } from "@/lib/mentoring/quote-deal";
import { getStore, mentorsReady } from "@/lib/mentoring/store";

export type QuoteResult={error?:string;message?:string};
const STALE={error:"그사이 견적이 바뀌었습니다. 새로고침 후 다시 확인해 주세요."};

/** 견적 보내기(send) · 회수(withdraw) · 빠진 안내메일 등록(mail) */
export async function manageQuote(_:QuoteResult,form:FormData):Promise<QuoteResult> {
  if(!(await siteAdminAccess())) return {error:"사이트 관리자만 견적을 보낼 수 있습니다."};
  const id=String(form.get("id")??"");
  const intent=form.get("intent");
  if(!inquiryId.test(id)||(intent!=="send"&&intent!=="withdraw"&&intent!=="mail")) return {error:"의뢰 정보를 다시 확인해 주세요."};
  const store=getStore();
  if(!store) return {error:"저장소가 연결되지 않았습니다."};
  const body=intent==="send"?readQuote(form):null;
  if(body&&"error" in body) return body;
  const missed:string[]=[];
  try {
    const [q]=await Promise.all([store.getProjectForMail(id),mentorsReady()]);
    const prev=q?.details?.quote;
    if(!q||String(prev?.version??0)!==form.get("version")) return STALE;
    let quote:ProjectQuote;
    if(body) quote=sendQuote(prev,body,new Date().toISOString());
    else {
      if(prev?.status!=="sent") return STALE;
      quote=intent==="withdraw"?{...prev,status:"withdrawn",version:prev.version+1}:prev;
    }
    if(quote!==prev&&!(await store.saveProjectQuote(id,quote))) return STALE;
    const saved={...q,details:{...q.details,quote}};
    // 견적은 이미 저장됐다. 메일이나 영업 보드가 안 되면 저장을 되돌리지 않고 알려 준다.
    const mail=await queueQuoteMail(store,saved).catch(()=>null);
    if(mail) deliverSoon(mail.ids,q.mentor);
    else missed.push("안내메일");
    if(intent==="send") await syncDeal(store,saved,quote).catch(e=>{console.error("[quote deal]",e);missed.push("영업 보드");});
  } catch(e) {
    console.error("[quote]",e);
    return {error:"견적을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요."};
  }
  revalidatePath("/mentoring/site");
  revalidatePath("/mentoring/admin");
  const done=intent==="send"?"견적을 보냈습니다.":intent==="withdraw"?"견적을 회수했습니다.":"안내메일을 등록했습니다.";
  if(!missed.length) return {message:done};
  return intent==="mail"?{error:"안내메일을 등록하지 못했습니다. 의뢰인 이메일과 메일 설정을 확인해 주세요."}
    :{message:`${done} 다만 ${missed.join(" · ")} 처리는 하지 못했으니 확인해 주세요.`};
}
