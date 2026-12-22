import { MAX_DEALS, OPEN_STAGES, type DealStage } from "./deals";
import type { ProjectMailRecord } from "./inquiries";
import { quoteTotal, type ProjectQuote } from "./quote";
import type { AnyStore } from "./store";

/**
 * 견적을 운영 담당자의 영업 보드에 옮긴다. 카드 id는 의뢰 id와 같아서 여러 번 저장해도 한 장이다.
 * 이미 계약·진행·완료로 옮긴 카드는 건드리지 않는다. 금액은 공급가액이다.
 */
export async function syncDeal(store:AnyStore,q:ProjectMailRecord,quote:ProjectQuote) {
  if(quote.status==="withdrawn") return;
  const deals=await store.listDeals(q.mentor);
  const before=deals.find(d=>d.id===q.id);
  if(before&&before.stage!=="lost"&&!OPEN_STAGES.includes(before.stage)) return;
  if(!before&&deals.length>=MAX_DEALS) throw new Error("영업 카드가 가득 찼습니다.");
  const stage:DealStage=quote.status==="sent"&&before?.stage!=="negotiation"?"proposal":"negotiation";
  const history=before?.history??[];
  const moved={
    stage,amount:quoteTotal(quote).supply,lost_reason:"",
    history:before?.stage===stage?history:[...history,{stage,at:new Date().toISOString()}].slice(-100),
  };
  if(before) return store.saveDeal({id:q.id,mentor:q.mentor,...moved});
  await store.saveDeal({
    id:q.id,mentor:q.mentor,...moved,
    title:((q.details?.topics?.join(" · ")||"사업개발")+" 프로젝트").slice(0,120),
    org:(q.organization||q.name||"의뢰 기업").slice(0,120),
    contact:q.email.trim().toLowerCase(),
    expected:"",offer:null,project:null,
    note:`프로젝트 의뢰 #${q.id.slice(0,8)}의 견적에서 만든 카드입니다. 금액은 부가세를 뺀 공급가액입니다.`,
  });
}
