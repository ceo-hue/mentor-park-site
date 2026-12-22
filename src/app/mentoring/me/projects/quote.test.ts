import { beforeEach, describe, expect, it, vi } from "vitest";
import { ownerOf } from "@/lib/mentoring/member-plaza";
import { sendQuote, type ProjectQuote } from "@/lib/mentoring/quote";
import { POST } from "./route";

const mocks=vi.hoisted(()=>({session:vi.fn(),read:vi.fn(),save:vi.fn(),queue:vi.fn(),deal:vi.fn(),push:vi.fn()}));
vi.mock("next/server",()=>({after:(fn:()=>unknown)=>fn()}));
vi.mock("@/lib/mentoring/member",()=>({memberSession:mocks.session}));
vi.mock("@/lib/mentoring/project-pool",()=>({publicExperts:async()=>[]}));
vi.mock("@/lib/mentoring/mails/project",()=>({queueQuoteMail:mocks.queue}));
vi.mock("@/lib/mentoring/deliver-soon",()=>({deliverSoon:vi.fn()}));
vi.mock("@/lib/mentoring/quote-deal",()=>({syncDeal:mocks.deal}));
vi.mock("@/lib/mentoring/push",()=>({pushToMentor:mocks.push}));
vi.mock("@/lib/mentoring/store",()=>({getStore:()=>({getProjectForMail:mocks.read,saveProjectQuote:mocks.save}),mentorsReady:async()=>{}}));

const id="a8c72554-ffff-4000-8000-000000000001";
const identity="company:client@example.test";
let quote:ProjectQuote;
const project=()=>({id,mentor:"owner",email:"client@example.test",details:{requester:ownerOf(identity),quote}});
const post=(body:unknown,headers:Record<string,string>={})=>POST(new Request("https://onair.test/mentoring/me/projects",{method:"POST",
  headers:{"Content-Type":"application/json",origin:"https://onair.test",host:"onair.test",...headers},body:JSON.stringify(body)}));
beforeEach(()=>{
  vi.clearAllMocks();
  quote=sendQuote(undefined,{items:[{name:"조사",amount:1000}],vat:"add",valid:"2999-01-01",memo:""},"t");
  mocks.session.mockResolvedValue({identity,email:"client@example.test",member:{role:"company",name:"테스트 기업",home:""}});
  mocks.read.mockImplementation(async()=>project());
  mocks.save.mockResolvedValue(true);
  mocks.queue.mockResolvedValue({ids:[]});
  mocks.deal.mockResolvedValue(undefined);
});

describe("의뢰인의 견적 답변",()=>{
  it("승인하면 누가 언제 승인했는지 남기고 운영팀에 알린다",async()=>{
    const res=await post({id,version:1,action:"approve"});
    expect(res.status).toBe(200);
    expect(mocks.save).toHaveBeenCalledWith(id,expect.objectContaining({status:"approved",version:2,decidedBy:"테스트 기업",decidedAt:expect.any(String)}));
    expect(mocks.queue).toHaveBeenCalledTimes(1);
    expect(mocks.push).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(await res.json())).not.toContain("decidedBy");
  });
  it("수정 요청은 내용이 있어야 한다",async()=>{
    expect((await post({id,version:1,action:"changes",request:"  "})).status).toBe(400);
    expect((await post({id,version:1,action:"changes",request:"줄여 주세요"})).status).toBe(200);
    expect(mocks.save).toHaveBeenCalledWith(id,expect.objectContaining({status:"changes",request:"줄여 주세요"}));
  });
  it("다른 계정의 의뢰에는 답할 수 없다",async()=>{
    mocks.session.mockResolvedValue({identity:"company:other@example.test",email:"other@example.test",member:{role:"company",name:"",home:""}});
    expect((await post({id,version:1,action:"approve"})).status).toBe(404);
    mocks.session.mockResolvedValue(null);
    expect((await post({id,version:1,action:"approve"})).status).toBe(401);
    expect(mocks.save).not.toHaveBeenCalled();
  });
  it("다른 사이트에서 보낸 요청은 거부한다",async()=>{
    expect((await post({id,version:1,action:"approve"},{origin:"https://evil.test"})).status).toBe(403);
  });
  it("바뀐 견적, 이미 답한 견적, 유효기간이 지난 견적은 승인하지 않는다",async()=>{
    expect((await post({id,version:2,action:"approve"})).status).toBe(409);
    quote={...quote,valid:"2020-01-01"};
    expect((await (await post({id,version:1,action:"approve"})).json()).error).toBe("expired");
    quote={...quote,valid:"2999-01-01",status:"approved"};
    expect((await post({id,version:1,action:"approve"})).status).toBe(409);
    expect(mocks.save).not.toHaveBeenCalled();
  });
});
