import { afterEach, describe, expect, it, vi } from "vitest";
import { teamBrief } from "./project-match";
import { parseAmount, quoteExpired, quoteTotal, quoteView, readQuote, sendQuote, type QuoteBody } from "./quote";
import { syncDeal } from "./quote-deal";
import { supabaseStore } from "./stores/supabase";
import type { Deal } from "./deals";
import type { ProjectMailRecord } from "./inquiries";
import type { AnyStore } from "./store";

const today="2026-12-22";
const body:QuoteBody={items:[{name:"조사",amount:1_500_000},{name:"제안서",amount:1_000_000}],vat:"add",valid:"2027-01-10",memo:""};
function form(rows:[string,string][],extra:Record<string,string>={}) {
  const f=new FormData();
  for(const [name,amount] of rows){f.append("item",name);f.append("amount",amount);}
  for(const [k,v] of Object.entries({vat:"add",valid:"2027-01-10",memo:"",...extra})) f.set(k,v);
  return f;
}
afterEach(()=>vi.unstubAllGlobals());

describe("견적 계산과 입력",()=>{
  it("부가세를 원 단위로 버림해 더한다",()=>{
    expect(quoteTotal(body)).toEqual({supply:2_500_000,tax:250_000,total:2_750_000});
    expect(quoteTotal({items:[{name:"a",amount:19}],vat:"add"})).toEqual({supply:19,tax:1,total:20});
    expect(quoteTotal({...body,vat:"none"}).total).toBe(2_500_000);
  });
  it("쉼표와 할인을 읽고 숫자가 아닌 금액은 받지 않는다",()=>{
    expect(parseAmount("1,500,000원")).toBe(1_500_000);
    expect(parseAmount("-100,000")).toBe(-100_000);
    for(const bad of ["","150만","1.5","1e9","-"]) expect(parseAmount(bad)).toBeNull();
  });
  it("빈 줄은 빼고 저장한다",()=>{
    expect(readQuote(form([["조사","1,500,000"],["",""],["제안서","1000000"]]),today)).toEqual(body);
  });
  it.each([
    ["항목 없음",form([["",""]])],["이름 없음",form([["","1000"]])],["금액 없음",form([["조사",""]])],
    ["합계가 0 이하",form([["조사","1000"],["할인","-1000"]])],["지난 유효기간",form([["조사","1000"]],{valid:"2026-12-21"})],
    ["없는 날짜",form([["조사","1000"]],{valid:"2027-02-30"})],["부가세 미선택",form([["조사","1000"]],{vat:""})],
  ])("%s이면 거부한다",(_,f)=>{expect(readQuote(f,today)).toHaveProperty("error");});
  it("다시 보내면 차수를 올리고 이전 견적과 요청을 남긴다",()=>{
    const first={...sendQuote(undefined,body,"t1"),status:"changes" as const,request:"줄여 주세요",decidedBy:"의뢰인",version:2};
    const second=sendQuote(first,{...body,vat:"none"},"t2");
    expect(second).toMatchObject({no:2,version:3,status:"sent",vat:"none",past:[{no:1,status:"changes",request:"줄여 주세요"}]});
    expect(second.request).toBeUndefined();
    expect(quoteView(second)).not.toHaveProperty("past");
    expect(quoteView({...second,status:"withdrawn"})).toEqual({status:"withdrawn",no:2});
  });
  it("유효기간 당일까지 유효하다",()=>{
    const q=sendQuote(undefined,body,"t");
    expect(quoteExpired(q,"2027-01-10")).toBe(false);
    expect(quoteExpired(q,"2027-01-11")).toBe(true);
    expect(quoteExpired({...q,status:"approved"},"2027-01-11")).toBe(false);
  });
  it("배정된 멘토의 요약에는 견적이 들어가지 않는다",()=>{
    const brief=teamBrief({id:"x",kind:"project",status:"requested",details:{
      assignment:{members:["a"],version:1,at:""},quote:sendQuote(undefined,body,"t")}},"a");
    expect(brief).not.toBeNull();
    expect(JSON.stringify(brief)).not.toMatch(/quote|1500000/);
  });
});

describe("영업 보드 반영",()=>{
  const q:ProjectMailRecord={id:"a8c72554-ffff-4000-8000-000000000001",mentor:"owner",email:"Client@example.test",name:"홍길동",organization:"",details:{topics:["B2B 영업"]}};
  let deals:Deal[];
  const store={listDeals:async()=>deals,saveDeal:async(input:Deal)=>{
    const i=deals.findIndex(d=>d.id===input.id);
    if(i<0) deals.push(input); else deals[i]={...deals[i],...input};
  }} as unknown as AnyStore;
  it("의뢰 한 건을 카드 한 장으로 유지하며 단계와 공급가액을 옮긴다",async()=>{
    deals=[];
    const sent=sendQuote(undefined,body,"t");
    await syncDeal(store,q,sent);
    expect(deals[0]).toMatchObject({id:q.id,stage:"proposal",amount:2_500_000,org:"홍길동",contact:"client@example.test"});
    await syncDeal(store,q,{...sent,status:"approved"});
    expect(deals).toHaveLength(1);
    expect(deals[0]).toMatchObject({stage:"negotiation",title:"B2B 영업 프로젝트"});
    expect(deals[0].history.map(h=>h.stage)).toEqual(["proposal","negotiation"]);
    await syncDeal(store,q,sendQuote(sent,body,"t2"));
    expect(deals[0].stage).toBe("negotiation");
  });
  it("이미 계약한 카드는 바꾸지 않는다",async()=>{
    deals=[{id:q.id,mentor:"owner",stage:"won",amount:1,history:[]} as unknown as Deal];
    await syncDeal(store,q,sendQuote(undefined,body,"t"));
    expect(deals[0]).toMatchObject({stage:"won",amount:1});
  });
});

describe("배정과 견적의 동시 저장",()=>{
  it("견적을 저장할 때 읽은 배정 버전도 그대로인지 확인하고 배정을 보존한다",async()=>{
    const calls:{url:URL;init?:RequestInit}[]=[];
    const details={topics:["IR"],assignment:{members:["a"],version:3,at:""}};
    let stale=false;
    vi.stubGlobal("fetch",async(input:string,init?:RequestInit)=>{
      calls.push({url:new URL(input),init});
      return Response.json(init?.method==="PATCH"?(stale?[]:[{id:"x"}]):[{details}]);
    });
    const store=supabaseStore("https://database.example.test","test-only");
    const quote=sendQuote(undefined,body,"t");
    expect(await store.saveProjectQuote("x",quote)).toBe(true);
    const patch=calls[1];
    expect(patch.url.searchParams.get("details->quote->>version")).toBe("is.null");
    expect(patch.url.searchParams.get("details->assignment->>version")).toBe("eq.3");
    expect(JSON.parse(String(patch.init?.body)).details).toEqual({...details,quote});
    stale=true;
    expect(await store.saveProjectQuote("x",quote)).toBe(false);
  });
});
