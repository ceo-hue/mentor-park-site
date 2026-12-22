import { after } from "next/server";
import { mailEnabled } from "./mails/send";
import { deliverNow } from "./mailWorker";

/** 대기열에 넣은 메일을 응답한 뒤 바로 보낸다. 못 보내면 정기 작업이 같은 대기열에서 다시 보낸다 */
export function deliverSoon(ids:string[],mentor:string) {
  if(!ids.length||!mailEnabled()) return;
  after(async()=>{
    for(const id of ids) {
      try { await deliverNow(id,mentor); }
      catch { console.error("[project notice] 대기열 확인 필요",id); }
    }
  });
}
