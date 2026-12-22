import { beforeEach, describe, expect, it, vi } from "vitest";
import { sendQuote } from "@/lib/mentoring/quote";
import { manageQuote } from "./quote-actions";

const mocks=vi.hoisted(()=>({admin:vi.fn(),read:vi.fn(),save:vi.fn(),queue:vi.fn(),deal:vi.fn(),deliver:vi.fn()}));
vi.mock("next/cache",()=>({revalidatePath:vi.fn()}));
vi.mock("@/lib/mentoring/auth",()=>({siteAdminAccess:mocks.admin}));
vi.mock("@/lib/mentoring/mails/project",()=>({queueQuoteMail:mocks.queue}));
vi.mock("@/lib/mentoring/deliver-soon",()=>({deliverSoon:mocks.deliver}));
vi.mock("@/lib/mentoring/quote-deal",()=>({syncDeal:mocks.deal}));
vi.mock("@/lib/mentoring/store",()=>({getStore:()=>({getProjectForMail:mocks.read,saveProjectQuote:mocks.save}),mentorsReady:async()=>{}}));

const id="a8c72554-ffff-4000-8000-000000000001";
const body={items:[{name:"조사",amount:1000}],vat:"add" as const,valid:"2999-01-01",memo:""};
function form(values:Record<string,string>={}) {
  const f=new FormData();
  for(const [k,v] of Object.entries({id,version:"0",intent:"send",item:"조사",amount:"1,000",vat:"add",valid:body.valid,memo:"",...values})) f.set(k,v);
  return f;
}
beforeEach(()=>{
  vi.clearAllMocks();
  mocks.admin.mockResolvedValue({role:"admin"});
  mocks.read.mockResolvedValue({id,mentor:"owner",email:"c@example.test",details:{topics:["IR"]}});
  mocks.save.mockResolvedValue(true);
  mocks.queue.mockResolvedValue({ids:["m1"]});
  mocks.deal.mockResolvedValue(undefined);
});

describe("사이트 관리 견적",()=>{
  it("관리자가 아니면 의뢰를 읽지도 않는다",async()=>{
    mocks.admin.mockResolvedValue(null);
    expect((await manageQuote({},form())).error).toMatch(/관리자/);
    expect(mocks.read).not.toHaveBeenCalled();
  });
  it("견적을 저장하고 메일과 영업 보드에 알린다",async()=>{
    expect((await manageQuote({},form())).message).toBe("견적을 보냈습니다.");
    expect(mocks.save).toHaveBeenCalledWith(id,expect.objectContaining({no:1,version:1,status:"sent",items:body.items}));
    expect(mocks.deliver).toHaveBeenCalledWith(["m1"],"owner");
    expect(mocks.deal).toHaveBeenCalledTimes(1);
  });
  it("다른 사람이 먼저 바꾼 견적은 저장하지 않고 메일도 보내지 않는다",async()=>{
    expect((await manageQuote({},form({version:"1"}))).error).toMatch(/새로고침/);
    mocks.save.mockResolvedValue(false);
    expect((await manageQuote({},form())).error).toMatch(/새로고침/);
    expect(mocks.queue).not.toHaveBeenCalled();
  });
  it("메일이나 영업 보드가 실패하면 저장은 두고 무엇이 빠졌는지 알린다",async()=>{
    mocks.queue.mockResolvedValue(null);
    mocks.deal.mockRejectedValue(new Error("no table"));
    vi.spyOn(console,"error").mockImplementation(()=>{});
    expect((await manageQuote({},form())).message).toMatch(/안내메일 · 영업 보드/);
  });
  it("답변 전 견적만 회수하고 이미 승인된 견적은 회수하지 않는다",async()=>{
    const quote=sendQuote(undefined,body,"t");
    mocks.read.mockResolvedValue({id,mentor:"owner",email:"c@example.test",details:{quote}});
    expect((await manageQuote({},form({intent:"withdraw",version:"1"}))).message).toMatch(/회수/);
    expect(mocks.save).toHaveBeenCalledWith(id,expect.objectContaining({status:"withdrawn",version:2}));
    mocks.save.mockClear();
    mocks.read.mockResolvedValue({id,mentor:"owner",details:{quote:{...quote,status:"approved"}}});
    expect((await manageQuote({},form({intent:"withdraw",version:"1"}))).error).toBeTruthy();
    expect(mocks.save).not.toHaveBeenCalled();
  });
});
