import { describe, expect, it } from "vitest";
import { projectMode, recommend, teamBrief, type Expert } from "./project-match";
import type { MentoringInquiry } from "./inquiries";

const expert = (slug:string,...tags:string[]):Expert=>({slug,name:slug,tags,photo:""});

describe("사업개발 전문가 추천",()=>{
  const pool=[
    expert("deck","IR","피치덱"),
    expert("advisor","IR","투자심사"),
    expert("partner","IR","피칭"),
    expert("developer","시제품 개발"),
  ];
  it.each([
    ["자문형","advisor"],["공동 실행형","partner"],["수행형","deck"],
  ])("%s에 맞는 경험을 우선하고 관련 분야의 근거만 표시한다",(mode,first)=>{
    const result=recommend(pool,["IR·투자 유치"],projectMode(mode));
    expect(result).toHaveLength(3);
    expect(result[0].expert.slug).toBe(first);
    expect(result[0].reason).toContain("IR");
    expect(result.map(r=>r.expert.slug)).not.toContain("developer");
  });
  it("여러 분야를 선택하면 다른 분야의 후보도 포함한다",()=>{
    const result=recommend(pool,["IR·투자 유치","MVP·바이브 코딩","IR·투자 유치"],"공동 실행형");
    expect(result[1].expert.slug).toEqual("developer");
    expect(new Set(result.map(r=>r.expert.slug)).size).toBe(3);
  });
  it("기타나 미지정 분야에 무관한 멘토를 채워 넣지 않는다",()=>{
    expect(recommend(pool,["기타","법인 설립"],"수행형")).toEqual([]);
    expect(projectMode("없음")).toBeUndefined();
  });
});

describe("프로젝트 배정 요약",()=>{
  const q:MentoringInquiry={id:"1",kind:"project",status:"requested",mentor:"owner",created_at:"",
    name:"의뢰인",message:"원문",organization:"회사",phone:"000",email:"example@example.test",note:"개인 메모",
    details:{stage:"아이디어 단계",topics:["법인 설립"],link:"https://example.test/",
      assignment:{members:["lead","partner"],at:"now",version:1}}};
  it("담당자와 참여자에게만 역할별 요약을 제공한다",()=>{
    expect(teamBrief(q,"lead")).toEqual({id:"1",status:"requested",role:"담당 멘토",stage:"아이디어 단계",
      topics:["법인 설립"],members:["lead","partner"],at:"now"});
    expect(teamBrief(q,"partner")?.role).toBe("프로젝트팀");
    expect(teamBrief(q,"other")).toBeNull();
  });
  it("기존 미배정 의뢰와 일반 멘토링, 행사 및 해제 이력은 제외한다",()=>{
    expect(teamBrief({...q,details:null},"lead")).toBeNull();
    expect(teamBrief({...q,kind:"mentoring"},"lead")).toBeNull();
    expect(teamBrief({...q,details:{...q.details,event:"event"}},"lead")).toBeNull();
    expect(teamBrief({...q,details:{assignment:{members:[],version:2,at:"now"}}},"lead")).toBeNull();
  });
});
