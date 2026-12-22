import { beforeEach, describe, expect, it, vi } from "vitest";
import { assignTeam } from "./project-actions";
import { publicExperts } from "@/lib/mentoring/project-pool";
import type { SiteOverride } from "@/lib/site/overrides";

const mocks=vi.hoisted(()=>({
  admin:vi.fn(), save:vi.fn(), overrides:vi.fn(), read:vi.fn(), queue:vi.fn(),
}));
vi.mock("@/lib/mentoring/mails/project",()=>({queueProjectMail:mocks.queue}));
vi.mock("@/lib/mentoring/mailWorker",()=>({deliverNow:vi.fn()}));
vi.mock("next/cache",()=>({revalidatePath:vi.fn()}));
vi.mock("@/lib/mentoring/auth",()=>({siteAdminAccess:mocks.admin}));
vi.mock("@/lib/mentoring/store",()=>({
  getStore:()=>({getProjectForMail:mocks.read,assignProjectInquiry:mocks.save,listSiteOverrides:mocks.overrides}),
  mentorsReady:async()=>{},
}));

const id="a8c72554-ffff-4000-8000-000000000001";
function request(){
  const form=new FormData();
  for(const [k,v] of Object.entries({id,version:"0",lead:"lee-kyungsun",team:"park-gitaek",intent:"save"})) form.set(k,v);
  return form;
}
beforeEach(()=>{
  vi.clearAllMocks();
  mocks.admin.mockResolvedValue({role:"admin"});
  mocks.save.mockResolvedValue(true);
  mocks.read.mockResolvedValue({id,mentor:"owner",details:{}});
  mocks.queue.mockResolvedValue({ids:[],missing:0});
  mocks.overrides.mockResolvedValue([]);
});

describe("사이트 관리 프로젝트 의뢰",()=>{
  it("관리자 권한이 없으면 의뢰와 명단을 조회하거나 저장하지 않는다",async()=>{
    mocks.admin.mockResolvedValue(null);
    expect((await assignTeam({},request())).error).toMatch(/관리자/);
    expect(mocks.save).not.toHaveBeenCalled();
    expect(mocks.overrides).not.toHaveBeenCalled();
  });
  it("담당 멘토를 맨 앞에 저장하고 해제 시 명단만 비운다",async()=>{
    const form=request();
    expect((await assignTeam({},form)).message).toMatch(/저장/);
    expect(mocks.save).toHaveBeenCalledWith(id,expect.objectContaining({version:1,members:["lee-kyungsun","park-gitaek"],at:expect.any(String)}));
    expect(mocks.queue).toHaveBeenCalledTimes(1);
    mocks.read.mockResolvedValue({id,mentor:"owner",details:{assignment:mocks.save.mock.calls[0][1]}});
    form.set("intent","release");
    form.set("version","1");
    expect((await assignTeam({},form)).message).toMatch(/해제/);
    expect(mocks.save).toHaveBeenLastCalledWith(id,expect.objectContaining({version:2,members:[],at:expect.any(String)}));
  });
  it("의뢰인에게 공개하는 진행 단계와 안내를 저장한다",async()=>{
    const form=request();
    form.set("phase","진행 중");
    form.set("update","  제안서 검토 중  ");
    await assignTeam({},form);
    expect(mocks.save).toHaveBeenCalledWith(id,expect.objectContaining({phase:"진행 중",update:"제안서 검토 중"}));
  });
  it.each([["phase","invalid"],["update","x".repeat(501)],["lead",""],["lead","missing"],["team","lee-kyungsun"],["version",""],["version","-1"],["intent","other"],["id","unknown"]])("잘못된 %s 입력을 거부한다",async(key,value)=>{
    const form=request();
    form.set(key,value);
    expect((await assignTeam({},form)).error).toBeTruthy();
    expect(mocks.save).not.toHaveBeenCalled();
  });
  it.each([{hidden:true},{blacklist:true,hidden:false}])("비공개 멘토는 추천과 배정 양쪽에서 제외한다",async data=>{
    const rows:SiteOverride[]=[{kind:"mentor",key:"lee-kyungsun",data,updated_at:""}];
    mocks.overrides.mockResolvedValue(rows);
    expect((await publicExperts()).map(m=>m.slug)).not.toContain("lee-kyungsun");
    expect((await assignTeam({},request())).error).toMatch(/배정할 수 없는/);
    expect(mocks.save).not.toHaveBeenCalled();
  });
  it("공개 설정 조회에 실패하면 명단을 노출하지 않는다",async()=>{
    mocks.overrides.mockRejectedValue(new Error("offline"));
    expect(await publicExperts()).toEqual([]);
    expect((await assignTeam({},request())).error).toBeTruthy();
    expect(mocks.save).not.toHaveBeenCalled();
  });
  it("다른 관리자가 먼저 저장한 의뢰는 새로고침을 안내한다",async()=>{
    mocks.save.mockResolvedValue(false);
    expect((await assignTeam({},request())).error).toMatch(/새로고침/);
    expect(mocks.queue).not.toHaveBeenCalled();
  });
});
