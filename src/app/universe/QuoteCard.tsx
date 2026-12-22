import { useState } from "react";
import type { MyProject } from "../mentoring/me/projects/route";
import { krw, QUOTE_REQUEST_LIMIT } from "@/lib/mentoring/quote";
import s from "./myProjects.module.css";

const date=new Intl.DateTimeFormat("ko-KR",{timeZone:"Asia/Seoul",year:"numeric",month:"numeric",day:"numeric"});
const ERRORS:Record<string,string>={
  login:"로그인이 끝났습니다. 다시 로그인해 주세요.",
  changed:"그사이 견적이 바뀌었습니다. 새 견적을 확인해 주세요.",
  expired:"유효기간이 지난 견적입니다. 수정 요청으로 새 견적을 받아 주세요.",
  busy:"요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.",
};

/** 내 의뢰의 견적: 항목을 보고 승인하거나 수정을 요청한다 */
export function QuoteCard({id,quote:q,reload}:{id:string;quote:NonNullable<MyProject["quote"]>;reload:()=>void}) {
  const [step,setStep]=useState<"approve"|"changes"|null>(null);
  const [text,setText]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  if(q.status==="withdrawn") return <section className={s.quote}><h3>견적</h3><p>운영팀이 견적을 다시 준비하고 있습니다.</p></section>;
  const open=q.status==="sent";
  const pick=(next:typeof step)=>{setError("");setStep(next);};
  async function answer(action:"approve"|"changes") {
    if(action==="changes"&&!text.trim()){setError("고치고 싶은 내용을 적어 주세요.");return;}
    if(q.status==="withdrawn") return;
    setBusy(true);setError("");
    try {
      const res=await fetch("/mentoring/me/projects",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({id,version:q.version,action,...(action==="changes"?{request:text}:{})})});
      if(res.ok){setStep(null);reload();return;}
      const data=await res.json().catch(()=>null);
      setError(ERRORS[data?.error]??"답변을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.");
      if(data?.error==="changed") reload();
    } catch {
      setError("연결을 확인하고 다시 시도해 주세요.");
    } finally {setBusy(false);}
  }
  return <section className={s.quote}>
    <header><h3>견적 {q.no>1&&q.no+"차"}</h3>
      <b>{q.status==="approved"?"승인했습니다":q.status==="changes"?"수정 요청함":q.expired?"유효기간 지남":"확인이 필요합니다"}</b></header>
    <dl>
      {q.items.map((item,i)=><div key={i}><dt>{item.name}</dt><dd>{krw(item.amount)}</dd></div>)}
      <div className={s.tax}><dt>공급가액</dt><dd>{krw(q.supply)}</dd></div>
      <div><dt>부가세</dt><dd>{q.vat==="add"?krw(q.tax):"없음"}</dd></div>
      <div className={s.total}><dt>합계</dt><dd>{krw(q.total)}</dd></div>
    </dl>
    {q.memo&&<p>{q.memo}</p>}
    <small>{date.format(new Date(q.sentAt))} 받음 · {q.valid.replaceAll("-",". ")}까지 유효{q.decidedAt&&" · "+date.format(new Date(q.decidedAt))+" 답변"}</small>
    {q.request&&<p><b>보낸 수정 요청</b>{"\n"+q.request}</p>}
    {q.status==="approved"&&<p>운영팀이 계약 내용을 준비해 안내드리겠습니다.</p>}
    {open&&step==="changes"&&<label>고치고 싶은 내용
      <textarea value={text} maxLength={QUOTE_REQUEST_LIMIT} onChange={e=>setText(e.target.value)} placeholder="예: 조사 대상을 20곳으로 줄이고 싶어요."/></label>}
    {open&&step==="approve"&&<p>합계 {krw(q.total)} 견적을 승인할까요? 승인해도 바로 결제되지 않으며, 계약 내용은 따로 확인합니다.</p>}
    {error&&<p role="alert" className={s.error}>{error}</p>}
    {open&&<div className={s.actions}>
      {step?<>
        <button type="button" className={s.main} disabled={busy} onClick={()=>answer(step)}>{busy?"보내는 중…":step==="approve"?"승인 확정":"수정 요청 보내기"}</button>
        <button type="button" disabled={busy} onClick={()=>pick(null)}>취소</button>
      </>:<>
        {!q.expired&&<button type="button" className={s.main} onClick={()=>pick("approve")}>견적 승인</button>}
        <button type="button" onClick={()=>pick("changes")}>수정 요청</button>
      </>}
    </div>}
  </section>;
}
