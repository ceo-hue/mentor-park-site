import { describe, expect, it, vi } from "vitest";
import { GET as company } from "../company/login/[token]/route";
import { GET as org } from "../org/login/[token]/route";
import { GET as mentor } from "./mail/[token]/route";
import { requestLogin, signupCompany } from "../member-actions";

const mocks=vi.hoisted(()=>({
  send:vi.fn(), welcome:vi.fn(), set:vi.fn(),
  roles:vi.fn().mockResolvedValue({company:true,org:true,mentor:{slug:"demo",name:"테스트"}}),
}));
vi.mock("next/headers",()=>({headers:async()=>new Headers()}));
vi.mock("@/lib/mentoring/member",()=>({rolesForEmail:mocks.roles}));
vi.mock("@/lib/mentoring/site",()=>({siteUrl:async()=>"https://example.com"}));
vi.mock("@/lib/mentoring/store",()=>({getStore:()=>({allowPmfLink:async()=>true,saveCompany:vi.fn()})}));
vi.mock("@/lib/mentoring/mail",()=>({
  mailEnabled:()=>true,mailCompanyLink:mocks.send,mailMentorLogin:mocks.send,mailOrgLink:mocks.send,mailCompanyWelcome:mocks.welcome,
}));
vi.mock("@/lib/mentoring/company-access",()=>({
  companyLinkPath:()=>"/mentoring/company/login/demo", companyLinkEmail:()=> "login@example.com", setCompanySession:mocks.set,
}));
vi.mock("@/lib/mentoring/org-access",()=>({
  orgLinkPath:()=>"/mentoring/org/login/demo", orgPrograms:async()=>[],orgProjects:async()=>[],
  orgLinkEmail:()=> "login@example.com",setOrgSession:mocks.set,
}));
vi.mock("@/lib/mentoring/auth",()=>({
  mentorLoginConfigured:()=>true,mentorFromMailLink:async()=>({slug:"demo"}),setMentorMailSession:mocks.set,clearAdminCookie:vi.fn(),
  mentorMailLinkPath:(_:unknown,seconds:number,next:string)=>"/mentoring/login/mail/demo?next="+encodeURIComponent(next),
}));

const next="/onair?tab=support&resume=sample";
const params=Promise.resolve({token:"demo"});
function form() {
  const f=new FormData();
  f.set("email","login@example.com");
  f.set("next",next);
  f.set("agree","on");
  f.set("terms","on");
  return f;
}
describe("로그인 메일에서 원래 서비스로 이동",()=>{
  it("기업, 기관, 멘토의 각 메일에서 인증 후 동일한 화면으로 돌려보낸다",async()=>{
    const result=await requestLogin({},form());
    expect(result.error).toBeUndefined();
    expect(mocks.send).toHaveBeenCalledTimes(3);
    for(const [{url}] of mocks.send.mock.calls) {
      const callback=url.includes("/org/")?org:url.includes("/company/")?company:mentor;
      const r=await callback(new Request(url),{params});
      expect(r.status).toBe(303);
      expect(r.headers.get("location")).toBe("https://example.com"+next);
    }
    expect(mocks.set).toHaveBeenCalledTimes(3);
  });
  it.each(["terms","agree"])("회원가입의 필수 동의가 빠지면 저장하거나 발송하지 않는다 (%s)",async key=>{
    const f=form();
    f.delete(key);
    expect((await signupCompany({},f)).error).toContain("동의");
    expect(mocks.welcome).not.toHaveBeenCalled();
  });
  it("신규 가입 확인 메일도 같은 경로를 유지한다",async()=>{
    mocks.roles.mockImplementationOnce(async()=>({company:false,org:false,mentor:null}));
    const result=await signupCompany({},form());
    expect(result.error).toBeUndefined();
    const url=mocks.welcome.mock.calls[0][0].url;
    expect(new URL(url).searchParams.get("next")).toBe(next);
  });
  it("원래 멘토 문의함 메일은 기존 관리 탭을 유지한다",async()=>{
    const r=await mentor(new Request("https://example.com/?next="+encodeURIComponent("/mentoring/admin?tab=inquiries&mentor=demo")),{params});
    expect(r.headers.get("location")).toBe("https://example.com/mentoring/admin?tab=inquiries&mentor=demo");
  });
});
