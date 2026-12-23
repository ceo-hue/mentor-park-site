"use client";

import { Saturn } from "@/components/ui/toggles/Marks";
import { useActionState, useState } from "react";
import type { MentoringInquiry } from "@/lib/mentoring/inquiries";
import { todayKST } from "@/lib/mentoring/config";
import { addDate, QUEUE_STATUS_LABEL, type QueueStatus } from "@/lib/mentoring/mailQueue";
import { quoteAlert } from "@/lib/mentoring/project-alerts";
import { krw, MAX_QUOTE_ITEMS, parseAmount, QUOTE_MEMO_LIMIT, QUOTE_NAME_LIMIT, QUOTE_STATUS_LABEL, quoteExpired, quoteTotal, type ProjectQuote, type QuoteBody } from "@/lib/mentoring/quote";
import { manageQuote } from "./quote-actions";

const input="min-h-11 w-full min-w-0 rounded-xl border border-ink/15 bg-white px-3 text-sm";
const date=new Intl.DateTimeFormat("ko-KR",{timeZone:"Asia/Seoul",month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"});

/** 프로젝트 의뢰 한 건의 견적: 보낸 견적의 상태와 견적 쓰기 */
export function QuoteBoard({q,states}:{q:MentoringInquiry;states:Record<string,QueueStatus>|null}) {
  const quote=q.details?.quote;
  const [writing,setWriting]=useState(false);
  const [state,action,pending]=useActionState(manageQuote,{});
  const result=<>
    {state.error&&<p role="alert" className="font-bold text-red-800">{state.error}</p>}
    {state.message&&<p role="status" className="font-bold text-emerald-800">{state.message}</p>}
  </>;
  return <section className="grid min-w-0 content-start gap-3 border-t border-ink/10 pt-5 text-sm lg:col-span-2">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-black">견적 {quote&&<span className="font-semibold text-mute">{quote.no}차 · {QUOTE_STATUS_LABEL[quote.status]}{quoteExpired(quote)&&" · 유효기간 지남"}</span>}</h3>
      {!writing&&<button type="button" onClick={()=>setWriting(true)} className="rounded-full border border-ink/15 bg-white px-4 py-2 font-bold">{quote?"새 견적 쓰기":"견적 쓰기"}</button>}
    </div>
    {quote&&<QuoteSummary q={q} quote={quote} states={states} action={action} pending={pending}/>}
    {writing?<QuoteForm q={q} quote={quote} action={action} pending={pending} close={()=>setWriting(false)}/>
      :!quote&&<p className="text-mute">견적을 보내면 의뢰인이 ‘내 의뢰’에서 승인하거나 수정을 요청합니다. 배정된 멘토에게는 금액이 보이지 않습니다.</p>}
    {result}
  </section>;
}

type FormProps={q:MentoringInquiry;action:(form:FormData)=>void;pending:boolean};

function Lines({body,brief}:{body:QuoteBody;/** 합계만 */brief?:boolean}) {
  const {supply,tax,total}=quoteTotal(body);
  return <dl className="grid gap-1.5 tabular-nums">
    {!brief&&body.items.map((item,i)=><div key={i} className="flex justify-between gap-4"><dt className="min-w-0 wrap-anywhere">{item.name}</dt><dd className="shrink-0">{krw(item.amount)}</dd></div>)}
    <div className="flex justify-between gap-4 border-t border-ink/10 pt-1.5 text-mute"><dt>{body.vat==="add"?"공급가액 · 부가세 10%":"공급가액 · 부가세 없음"}</dt><dd>{krw(supply)}{!!tax&&" + "+krw(tax)}</dd></div>
    <div className="flex justify-between gap-4 text-base font-black"><dt>합계</dt><dd>{krw(total)}</dd></div>
  </dl>;
}

function QuoteSummary({q,quote,states,action,pending}:FormProps&{quote:ProjectQuote;states:Record<string,QueueStatus>|null}) {
  const mail=states?.[quoteAlert(q.id,quote,"sent").key];
  return <div className="grid gap-3 rounded-xl bg-sky-0 p-4">
    <Lines body={quote}/>
    {quote.memo&&<p className="whitespace-pre-wrap wrap-anywhere text-mute">{quote.memo}</p>}
    <p className="text-xs text-mute">{date.format(new Date(quote.sentAt))} 보냄 · {quote.valid.replaceAll("-",". ")}까지
      {quote.decidedAt&&<> · {date.format(new Date(quote.decidedAt))} {quote.decidedBy} {quote.status==="approved"?"승인":"수정 요청"}</>}</p>
    {quote.request&&<p className="rounded-lg bg-amber-50 p-3 whitespace-pre-wrap wrap-anywhere text-amber-900"><b>수정 요청</b><br/>{quote.request}</p>}
    {quote.status==="sent"&&<form action={action} className="flex flex-wrap items-center gap-2 text-xs">
      <input type="hidden" name="id" value={q.id}/><input type="hidden" name="version" value={quote.version}/>
      <span>안내메일 <b className={!mail||mail==="failed"?"text-amber-900":"text-planet-ink"}>{!states?"확인 불가":mail?QUEUE_STATUS_LABEL[mail]:"미등록"}</b></span>
      {states&&!mail&&<button name="intent" value="mail" disabled={pending} className="rounded-full border border-ink/15 bg-white px-3 py-2 font-bold">안내메일 등록</button>}
      <button name="intent" value="withdraw" disabled={pending} className="ml-auto px-2 py-2 font-semibold text-red-800">견적 회수</button>
    </form>}
    {!!quote.past?.length&&<details className="text-xs">
      <summary className="flex w-fit list-none items-center gap-1.5 [&::-webkit-details-marker]:hidden cursor-pointer font-bold text-mute">이전 견적 {quote.past.length}건<Saturn size={18}/></summary>
      <ul className="mt-2 grid gap-1">{quote.past.toReversed().map(p=><li key={p.no} className="wrap-anywhere">{p.no}차 · {krw(quoteTotal(p).total)} · {p.status==="sent"?"답변 전 교체":QUOTE_STATUS_LABEL[p.status]} · {date.format(new Date(p.sentAt))}{p.request&&" · "+p.request}</li>)}</ul>
    </details>}
  </div>;
}

type Row={key:number;name:string;amount:string};
function QuoteForm({q,quote,action,pending,close}:FormProps&{quote?:ProjectQuote;close:()=>void}) {
  const today=todayKST();
  const [rows,setRows]=useState<Row[]>(()=>quote?quote.items.map((item,key)=>({key,name:item.name,amount:item.amount.toLocaleString("ko-KR")})):[{key:0,name:"",amount:""}]);
  const [vat,setVat]=useState<QuoteBody["vat"]>(quote?.vat??"add");
  const [valid,setValid]=useState(quote&&quote.valid>=today?quote.valid:addDate(today,14));
  const [memo,setMemo]=useState(quote?.memo??"");
  const [confirm,setConfirm]=useState(false);
  const filled=rows.filter(r=>r.name.trim()||r.amount.trim());
  const items=filled.map(r=>({name:r.name.trim(),amount:parseAmount(r.amount)??0}));
  const ready=filled.length>0&&filled.every(r=>r.name.trim()&&parseAmount(r.amount)!==null)&&quoteTotal({items,vat}).supply>0&&valid>=today;
  const change=(key:number,patch:Partial<Row>)=>setRows(list=>list.map(r=>r.key===key?{...r,...patch}:r));
  return <form action={action} className="grid gap-3 rounded-xl border border-ink/10 p-4">
    <input type="hidden" name="id" value={q.id}/><input type="hidden" name="version" value={quote?.version??0}/>
    <input type="hidden" name="intent" value="send"/>
    <fieldset disabled={pending} hidden={confirm} className="grid min-w-0 gap-3">
      {rows.map((r,i)=><div key={r.key} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:grid-cols-[minmax(0,1fr)_8.5rem_auto]">
        <input className={input+" max-sm:col-span-2"} name="item" aria-label={`항목 ${i+1}`} placeholder="예: 고객사 조사 30곳" maxLength={QUOTE_NAME_LIMIT} value={r.name} onChange={e=>change(r.key,{name:e.target.value})}/>
        <input className={input+" text-right tabular-nums"} name="amount" aria-label={`항목 ${i+1} 금액 (원)`} placeholder="금액 (원)" value={r.amount}
          onChange={e=>change(r.key,{amount:e.target.value})} onBlur={()=>{const n=parseAmount(r.amount);if(n!==null) change(r.key,{amount:n.toLocaleString("ko-KR")});}}/>
        <button type="button" aria-label={`항목 ${i+1} 지우기`} disabled={rows.length===1} onClick={()=>setRows(list=>list.filter(x=>x.key!==r.key))} className="px-2 text-mute disabled:opacity-30">✕</button>
      </div>)}
      <button type="button" disabled={rows.length>=MAX_QUOTE_ITEMS} onClick={()=>setRows(list=>[...list,{key:Math.max(...list.map(r=>r.key))+1,name:"",amount:""}])}
        className="justify-self-start rounded-full border border-ink/15 bg-white px-3 py-2 text-xs font-bold disabled:opacity-40">+ 항목 추가</button>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1.5 font-bold">부가세
          <select className={input} name="vat" value={vat} onChange={e=>setVat(e.target.value==="none"?"none":"add")}><option value="add">별도 (10% 더하기)</option><option value="none">없음</option></select>
        </label>
        <label className="grid gap-1.5 font-bold">유효기간
          <input className={input} type="date" name="valid" required min={today} value={valid} onChange={e=>setValid(e.target.value)}/>
        </label>
      </div>
      <label className="grid gap-1.5 font-bold">의뢰인에게 보일 안내 (선택)
        <textarea className={input+" py-3 font-normal"} name="memo" rows={3} maxLength={QUOTE_MEMO_LIMIT} value={memo} onChange={e=>setMemo(e.target.value)} placeholder="업무 범위, 예상 기간, 지급 시기를 적어 주세요."/>
      </label>
    </fieldset>
    <Lines body={{items,vat,valid,memo}} brief={!confirm}/>
    {confirm&&<p className="whitespace-pre-wrap wrap-anywhere text-mute">{memo.trim()&&memo.trim()+"\n"}{valid.replaceAll("-",". ")}까지 유효</p>}
    {confirm&&<p className="font-bold">{q.name} 님께 이 견적을 보낼까요? {quote?.status==="approved"?"이미 승인된 견적을 대신하며 다시 승인받아야 합니다.":"보낸 뒤에는 고칠 수 없고, 새 견적으로 바꿀 수 있습니다."}</p>}
    <div className="flex flex-wrap gap-2">
      {confirm?<button key="send" disabled={pending} className="rounded-full bg-planet-ink px-5 py-3 font-bold text-white disabled:opacity-45">{pending?"보내는 중…":"견적 보내기"}</button>
        :<button key="check" type="button" disabled={!ready} onClick={()=>setConfirm(true)} className="rounded-full bg-planet-ink px-5 py-3 font-bold text-white disabled:opacity-45">내용 확인</button>}
      <button type="button" disabled={pending} onClick={()=>confirm?setConfirm(false):close()} className="px-3 font-semibold text-mute">{confirm?"고치기":"닫기"}</button>
    </div>
  </form>;
}
