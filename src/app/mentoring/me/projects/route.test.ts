import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setCompanySession } from "@/lib/mentoring/company-access";
import { ownerOf } from "@/lib/mentoring/member-plaza";
import { GET } from "./route";

const browser=vi.hoisted(()=>({jar:new Map<string,string>()}));
vi.mock("next/headers",()=>({
  cookies:async()=>({
    set:(key:string,value:string)=>browser.jar.set(key,value),
    get:(key:string)=>browser.jar.has(key)?{value:browser.jar.get(key)}:undefined,
  }),
}));
vi.mock("@/lib/mentoring/project-pool",()=>({
  publicExperts:async()=>[{slug:"mentor-a",name:"공개 멘토",photo:"photo",tags:["비공개 필드"]}],
}));

const email="member_a@example.test";
const owner=ownerOf("company:"+email);
const record={
  kind:"project",email:"contact@example.test",phone:"비공개 연락처",note:"내부 메모",
  status:"requested",message:"사업 제휴 요청",created_at:"2026-11-10T09:30:00Z",
};
const assignment={members:["mentor-a","hidden-mentor"],version:2,phase:"진행 중",update:"자료 검토 중",at:"2026-12-04T00:00:00Z"};
const rows=[
  {...record,id:"owned",details:{requester:owner,topics:["사업 제휴"],assignment,mode:"자문형",recommendations:["internal"],previousNotes:[{note:"민감한 메모"}]}},
  {...record,id:"guest",email:email.toUpperCase(),status:"reviewed",details:{link:"javascript:void(0)"}},
  {...record,id:"wildcard",email:"memberxa@example.test",details:null},
  {...record,id:"conflict",email,details:{requester:"other"}},
  {...record,id:"event",email,details:{event:"example"}},
  {...record,id:"mentoring",kind:"mentoring",email},
];

beforeEach(()=>{
  browser.jar=new Map();
  vi.stubEnv("SUPABASE_URL","https://database.example.test");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY","test-only");
  vi.stubEnv("MENTOR_LOGIN_SECRET","test-only");
  vi.stubGlobal("fetch",vi.fn(async(input:string)=>{
    const url=new URL(input);
    if(!url.pathname.endsWith("/mentor_inquiries")) return Response.json([]);
    const params=url.searchParams;
    expect(params.get("kind")).toBe("eq.project");
    expect(params.get("details->>event")).toBe("is.null");
    expect(params.get("select")).not.toContain("note");
    // DB에서 다른 사용자의 행까지 반환하는 경우에도 세션 기준으로 다시 거른다.
    if(params.get("details->>requester")==="is.null"){
      expect(params.get("email")).toContain("ilike.");
      return Response.json(rows.slice(1));
    }
    return Response.json([rows[0]]);
  }));
});
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});

describe("워크스페이스 내 의뢰",()=>{
  it("로그인하지 않으면 조회하지 않는다",async()=>{
    expect((await GET()).status).toBe(401);
    expect(vi.mocked(fetch).mock.calls.some(([url])=>String(url).includes("/mentor_inquiries"))).toBe(false);
  });
  it("계정으로 접수한 의뢰와 본인 이메일의 비회원 의뢰만 보여 준다",async()=>{
    await setCompanySession(email);
    const res=await GET();
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    const data=await res.json();
    expect(data.projects).toEqual([
      {id:"owned",submitted:record.created_at,message:record.message,topics:["사업 제휴"],mode:"자문형",
        phase:"진행 중",update:assignment.update,updated:assignment.at,members:[{name:"공개 멘토",slug:"mentor-a",photo:"photo"},null]},
      {id:"guest",submitted:record.created_at,message:record.message,topics:[],phase:"검토 중",members:[]},
    ]);
    expect(vi.mocked(fetch).mock.calls.some(([url])=>String(url).includes("member%5C_a"))).toBe(true);
  });
  it("다른 기기로도 이어지며 연락 이메일만 같은 계정으로는 볼 수 없다",async()=>{
    await setCompanySession(email.toUpperCase());
    expect((await (await GET()).json()).projects).toHaveLength(2);
    browser.jar=new Map();
    await setCompanySession(record.email);
    expect((await (await GET()).json()).projects).toEqual([]);
  });
  it("재배정 대기 중에는 이전 담당자와 안내가 남지 않는다",async()=>{
    await setCompanySession(email);
    vi.stubGlobal("fetch",async(url:string)=>Response.json(url.includes("requester=eq.")?[{
      ...record,id:"released",details:{requester:owner,assignment:{...assignment,members:[]}},
    }]:[]));
    const {projects}=await (await GET()).json();
    expect(projects[0]).toMatchObject({phase:"재배정 대기",members:[]});
    expect(projects[0]).not.toHaveProperty("update");
  });
});
