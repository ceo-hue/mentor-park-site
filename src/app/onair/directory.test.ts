import { describe, expect, it } from "vitest";
import type { Plaza, PlazaEvent } from "@/lib/site/onair";
import { byStatus, directory, fieldsOf, matches, noticeCard, relatedMentors } from "./directory";

const event:PlazaEvent = {
  key:"test",name:"창업 특강",when:"12월 9일",date:"2026-12-09",ended:true,featured:true,
  line:"강의",state:"past",mentors:["one","hidden"],place:"서울",poster:"",href:"/events/test",external:false,tickets:null,
};
const data:Plaza = {
  minute:"202612170900", events:[event],
  ideas:[{id:"abcd1",title:"예약 비서",tagline:"노쇼를 줄여요",stage:"idea",region:"",resonance:63,responses:4,buy:2,created_at:"2026-12-18"}],
  mentors:["one","two"].map(slug=>({slug,name:slug,title:"멘토",summary:"창업 멘토",tags:["IR"],photo:""})),
  programs:[{id:17,name:"입주 지원",start:"202612010900",end:"202612171800",region:"서울",district:"중랑구",form:"입주",target:"청년",stage:"예비",benefit:"",period:"",contact:"",agency:"",host:"",source:"",url:""}],
};

describe("광장",()=>{
  it("안내 기간이 남은 종료 행사는 지난 행사에서만 보여 준다",()=>{
    const d=directory(data,data.minute);
    expect(d.events).toHaveLength(0);
    expect(d.home.some(i=>i.event)).toBe(false);
    expect(relatedMentors(data,d.past[0]).map(m=>m.slug)).toEqual(["one"]);
  });
  it("행사 후 남은 상담 티켓은 멘토 요청 기한으로 안내한다",()=>{
    const ongoing:PlazaEvent={...event,state:"live",tickets:{open:true,total:8,left:2,until:"2026-12-21"}};
    const d=directory({...data,events:[ongoing]},data.minute);
    expect(d.home[0]).toMatchObject({kind:"멘토링 접수",date:"12.21 요청 마감",href:"/events/test"});
    expect(d.past).toHaveLength(0);
  });
  it("브레인 공고 ID를 유지하고 신청 마감 분이 지나면 추천에서 뺀다",()=>{
    expect(directory(data,"202612171800").support[0].href).toBe("/support?notice=17");
    expect(directory(data,"202612171801").support).toHaveLength(0);
  });
  it("상태 버튼은 지금 신청 가능 · 마감 임박 · 곧 열림으로 나눈다",()=>{
    const ongoing:PlazaEvent={...event,key:"on",state:"live",ended:false,tickets:{open:true,total:8,left:2,until:"2026-12-30"}};
    const upcoming:PlazaEvent={...event,key:"up",state:"upcoming",ended:false,date:"2027-01-10"};
    const d=directory({...data,events:[ongoing,upcoming]},data.minute);
    const later=noticeCard({...data.programs[0],id:18,start:"202701050900",end:"202701201800"},data.minute);
    const all=[...d.all,later];
    const ids=(f:Parameters<typeof byStatus>[1])=>byStatus(all,f,data.minute).map(i=>i.id);
    expect(ids("open")).toEqual(["support:17","event:on","crew","diagnosis"]);
    expect(ids("closing")).toEqual(["support:17"]);
    expect(ids("soon")).toEqual(["support:18","event:up"]);
  });
  it("멘토 전문 분야를 분야 버튼으로 묶는다",()=>{
    expect(fieldsOf(["투자유치·IR","투자심사","ESG 경영"])).toEqual(["투자·IR","창업 보육·컨설팅"]);
    expect(fieldsOf(["PMF 검증"])).toEqual(["고객 검증·PMF"]);
  });
  it("공백과 대소문자에 관계없이 검색어를 모두 확인한다",()=>{
    expect(matches("서울 IR 피칭","ir피칭 서울")).toBe(true);
    expect(matches("IR 피칭","투자 서울")).toBe(false);
  });
});

describe("PMF 참여 = 쇼룸", () => {
  it("lists public ideas before the self-diagnosis", () => {
    const d = directory(data, data.minute);
    expect(d.pmf.map(i => i.id)).toEqual(["idea:abcd1", "diagnosis"]);
    expect(d.pmf[0]).toMatchObject({ href: "/pmf/abcd1", date: "공명 63%", kind: "아이디어" });
  });
});
