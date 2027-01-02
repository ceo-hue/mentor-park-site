import { describe, expect, it } from "vitest";
import type { Plaza, PlazaEvent } from "@/lib/site/onair";
import { closedCards, byStatus, directory, fieldsOf, matches, noticeCard, relatedMentors } from "./directory";
import { grantRows, pastOrder } from "./grantFilters";

const event:PlazaEvent = {
  key:"test",name:"창업 특강",when:"12월 9일",date:"2026-12-09",ended:true,featured:true,
  line:"강의",state:"past",mentors:["one","hidden"],place:"서울",poster:"",href:"/events/test",external:false,tickets:null,
};
const data:Plaza = {
  minute:"202612170900", events:[event],
  mentors:["one","two"].map(slug=>({slug,name:slug,title:"멘토",summary:"창업 멘토",tags:["IR"],photo:""})),
  programs:[{id:17,name:"입주 지원",start:"202612010900",end:"202612171800",region:"서울",district:"중랑구",form:"입주",target:"청년",stage:"예비",benefit:"",period:"",contact:"",agency:"",host:"",source:"",url:""}],
};

describe("광장",()=>{
  it("안내 기간이 남은 종료 행사는 지난 프로그램에서만 보여 준다",()=>{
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
    expect(directory(data,"202612171800").support[0].href).toBe("/?tab=support&notice=17");
    expect(directory(data,"202612171801").support).toHaveLength(0);
  });
  it("상태 버튼은 지금 신청 가능 · 마감 임박 · 곧 열림으로 나눈다",()=>{
    const ongoing:PlazaEvent={...event,key:"on",state:"live",ended:false,tickets:{open:true,total:8,left:2,until:"2026-12-30"}};
    const upcoming:PlazaEvent={...event,key:"up",state:"upcoming",ended:false,date:"2027-01-10"};
    const d=directory({...data,events:[ongoing,upcoming]},data.minute);
    const later=noticeCard({...data.programs[0],id:18,start:"202701050900",end:"202701201800"},data.minute);
    const all=[...d.all,later];
    const ids=(f:Parameters<typeof byStatus>[1])=>byStatus(all,f,data.minute).map(i=>i.id);
    expect(ids("open")).toEqual(["support:17","event:on","crew"]);
    expect(ids("closing")).toEqual(["support:17"]);
    expect(ids("soon")).toEqual(["support:18","event:up"]);
  });
  it("마감된 공고는 해마다 낸 것을 저마다 남기고, 본 공고가 있는 예고와 신청할 수 있는 공고는 뺀다",()=>{
    const one=data.programs[0], rows=[{...one,id:1,end:"202401010000",series:9},{...one,id:2,end:"202501010000",series:9},
      {...one,id:3,start:undefined,end:undefined,period:"’25.1월",source:"2025 통합공고 p.1",series:9},{...one,id:4,start:undefined,end:undefined,period:"’25.1월",source:"2025 통합공고 p.2",series:8},{...one,id:5,end:"209901010000"}];
    expect(closedCards(rows,"202701021200").map(i=>i.notice!.id)).toEqual([1,2,4]);
    expect(pastOrder(grantRows(closedCards(rows,"202701021200"),"202701021200")).map(r=>r.item.notice!.id)).toEqual([2,1,4]);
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
