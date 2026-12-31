import { afterEach, expect, it, vi } from "vitest";
import { announcement, attachments, checkDocuments, type Page } from "./documents";
import { fromBizinfo, type FeedProgram } from "./feed";
import { analyzePending, withEvidence } from "./analyze-grants";
import { CAP, openBudget, totals } from "./grant-budget";
import { createHash } from "node:crypto";

vi.mock("server-only", () => ({}));
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});
const day = "20261220";
const notice = ():FeedProgram => fromBizinfo({
  pblancNm:"초기창업", pblancId:"PBLN_000000000128093", pblancUrl:"https://www.bizinfo.go.kr/x",
  bsnsSumryCn:"자세한 내용은 공고문 참조", trgetNm:"중소기업",
},day)!;
const html = '<a href="/cmm/fms/fileDown.do?fileSn=1&amp;downloadToken=temporary" title="첨부파일 공고문.pdf 다운로드">';
const base = "https://www.bizinfo.go.kr";

it("공식 사이트에서 공고문만 선택하고 임의의 외부 주소는 열지 않는다",()=>{
  expect(announcement(notice())).toContain("pblancId=PBLN_000000000128093");
  expect(attachments(html+html.replace("공고문","개인정보 동의서")+'<a href="https://example.com/abc.pdf">',base))
    .toEqual([{name:"공고문.pdf",url:base+"/cmm/fms/fileDown.do?fileSn=1&downloadToken=temporary"}]);
  expect(attachments('<a title="[첨부파일] 모집공고.hwpx"></a><a href="/afile/fileDownload/abc-123_4">',"https://www.k-startup.go.kr"))
    .toHaveLength(0);
  expect(announcement({...notice(),attachmentKey:"kstartup:180001"})).toBeUndefined();
});

it("임시 URL만 바뀌면 다시 분석하지 않고 교체된 파일은 이전 근거를 지운다",async()=>{
  const p=notice();
  const sha=(v:string)=>createHash("sha256").update(v).digest("hex");
  p.documents={digest:sha(sha("%PDF-sample")),checked:"20261218"};
  p.highlights={items:["이전 혜택"],terms:[]};
  let response=html;
  vi.stubGlobal("fetch",vi.fn(async (url:string)=>new Response(url.includes("fileDown") ? "%PDF-sample":"<html>"+response+"</html>")));
  await checkDocuments([p],day,new AbortController().signal);
  expect(p.highlights?.items).toEqual(["이전 혜택"]);
  expect(p.pendingSince).toBeUndefined();
  response="";
  await checkDocuments([p],day,new AbortController().signal);
  expect(p.highlights).toBeUndefined();
  expect(p.pendingSince).toBe(day);
});

it("근거 페이지를 모델이 아닌 원문 대조로 정하고, 다른 페이지에 없는 숫자를 버린다",()=>{
  const p=notice();
  const pages=[{file:"사업.hwp",hash:"abcdef",page:4,text:"사업화 자금 지원 / 최대 500만 원 지원 / 기업 자부담 20%"}];
  const summary=withEvidence(p,{id:p.id,items:["사업화 자금"],amounts:["최대 500만 원 지원","최대 800만 원 지원"],
    contribution:["기업 자부담 20%"],eligibility:["중소기업"]},pages);
  expect(summary?.terms).toEqual(["최대 500만 원 지원"]);
  expect(summary?.evidence).toEqual([{file:"사업.hwp",hash:"abcdef",page:4,quotes:["최대 500만 원 지원","기업 자부담 20%","사업화 자금"]}]);
});

it("월말에는 동시 호출 예산을 먼저 차감하고 미확인 비용은 재사용하지 않는다",()=>{
  const old={20261201:{input:0,output:0,requests:0,scans:0,held:CAP-17_000_000}};
  const run=openBudget(old,day,10);
  expect(totals(run.reserved,"202612").held).toBe(CAP);
  const settle=run.start(false);
  expect(()=>run.start(true)).toThrow("budget");
  settle(500,100);
  settle(500,100);
  expect(totals(run.usage,"202612").cost).toBe(150000);
  run.start(true);
  expect(()=>openBudget(run.usage,day,1).start(false)).toThrow("budget");
  expect(()=>openBudget(run.usage,"20270101",1).start(false)).not.toThrow();
});

it("예산이 소진되면 외부 호출 없이 대기 상태를 유지한다",async()=>{
  const p={...notice(),pendingSince:day};
  const calls=vi.fn();
  vi.stubEnv("ANTHROPIC_API_KEY","mock");
  vi.stubGlobal("fetch",calls);
  const result=await analyzePending([p],day,new AbortController().signal,openBudget({},day,0),new Map());
  expect(result).toMatchObject({ok:false,pending:1,error:"budget"});
  expect(p.pendingSince).toBe(day);
  expect(calls).not.toHaveBeenCalled();
});

it("스캔 판독과 카드 요약을 모두 계상하고 판독 결과에 원본 쪽을 연결한다",async()=>{
  const p:FeedProgram={...notice(),pendingSince:day};
  const pages:Page[]=[{file:"공고.pdf",hash:"xx",page:2,text:"",image:new Uint8Array([1,2])}];
  const budget=openBudget({},day,2);
  const results=[{pages:["시제품 제작 지원"]},{notices:[{id:p.id,items:["시제품 제작"],amounts:[],contribution:[],eligibility:[]}]}];
  vi.stubEnv("ANTHROPIC_API_KEY","mock");
  vi.stubGlobal("fetch",vi.fn(async()=>Response.json({usage:{input_tokens:700,output_tokens:130},stop_reason:"end_turn",
    content:[{type:"text",text:JSON.stringify(results.shift())}]})));
  await analyzePending([p],day,new AbortController().signal,budget,new Map([[p.id,pages]]));
  expect(p.highlights?.evidence?.[0]).toMatchObject({page:2,scanned:true});
  expect(totals(budget.usage,"202612")).toMatchObject({input:1400,output:260,requests:2,scans:1,held:0});
});
