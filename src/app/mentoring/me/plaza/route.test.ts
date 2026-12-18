import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "./route";
import type { MemberActivity } from "@/lib/mentoring/stores/shared";
import { WAITLIST_NOTE } from "@/lib/mentoring/inquiries";

const account = vi.hoisted(()=>({email:""}));
const keys=new Set<string>();
let data:MemberActivity;
vi.mock("@/lib/mentoring/member",()=>({
  MEMBER_LABEL:{company:"기업"},
  memberSession:async()=>account.email?{
    member:{role:"company",name:"테스트",home:"/mentoring/company"},
    identity:"company:"+account.email,email:account.email,
  }:null,
}));
vi.mock("@/lib/mentoring/store",()=>({
  mentorsReady: async()=>{},
  getStore:()=>({
    listPlazaKeys:async()=>[...keys],
    saveSiteOverride:async(_:string,key:string,value:unknown)=>value?keys.add(key):keys.delete(key),
    memberActivity:async()=>data,
    getProject:async()=>({name:"초기 창업팀",groups:[{id:"g",name:"피칭",date:"2026-12-29",start:"10:00",end:"11:00"}]}),
  }),
}));

vi.mock("@/lib/site/settings", () => ({
  siteSettings: async () => ({ mentors: new Map(), events: new Map([["hidden", { hidden: true }]]) }),
}));
vi.mock("@/lib/site/custom-events", () => ({
  allEvents: () => [
    { slug: "spring", title: "창업 행사", date: "2099-05-05", start: "09:00", end: "11:00" },
    { slug: "hidden", title: "숨긴 행사", date: "2099-05-06" },
  ],
}));
vi.mock("@/lib/support/catalog-server", () => ({
  supportCatalog: async () => ({ programs: [{ id: 651, name: "시제품 지원", period: "상시", contact: "private" }] }),
}));

const endpoint="https://example.test/mentoring/me/plaza";
const read=async()=> (await GET(new Request(endpoint+"?calendar=1"))).json();
const write=(owner:string,id:string,on=true,kind="liked",origin="https://example.test")=>POST(new Request(endpoint,{
  method:"POST",headers:{"Content-Type":"application/json",origin},body:JSON.stringify({owner,kind,id,on}),
}));
const alice="alice@example.test";
const bob="bob@example.test";

beforeEach(()=>{
  account.email=alice;
  keys.clear();
  data={bookings:[],requests:[],groups:[]};
});

describe("회원별 광장",()=>{
  it("두 기기가 독립적으로 저장하고 한 항목을 삭제해도 다른 기록이 남는다",async()=>{
    const pc=await read(), mobile=await read();
    await Promise.all([write(pc.owner,"event:spring"),write(mobile.owner,"support:651",true,"schedule")]);
    await write(pc.owner,"event:spring");
    expect(await read()).toMatchObject({liked:["event:spring"],schedule:["support:651"]});
    await write(mobile.owner,"event:spring",false);
    expect(await read()).toMatchObject({liked:[],schedule:["support:651"]});
  });
  it("로그아웃·계정 교체·다른 출처 요청과 임의의 저장 키를 차단한다",async()=>{
    const {owner}=await read();
    expect((await write(owner,"http://test")).status).toBe(400);
    expect((await write(owner,"crew",true,"liked","https://elsewhere.test")).status).toBe(403);
    await write(owner,"crew");
    account.email=bob;
    expect((await write(owner,"crew",false)).status).toBe(409);
    expect((await read()).liked).toEqual([]);
    account.email="";
    expect(await read()).toEqual({member:null});
    expect((await write(owner,"crew")).status).toBe(401);
  });
  it("예약 시각·상태 변경과 취소를 반영하며 타인의 일정과 내부 메모는 돌려주지 않는다",async()=>{
    const b:MemberActivity["bookings"][number]={email:alice.toUpperCase(),mentor:"park",date:"2026-12-28",hour:14,minute:30,minutes:30,
      meeting_mode:"remote",project:null,session_no:null,session_done:false,status:"requested"};
    data.bookings.push(b,{...b,email:bob},{...b,status:"declined"});
    data.requests.push({email:alice,status:"requested",mentor:"park",details:{event:"spring"},note:WAITLIST_NOTE});
    data.groups.push({project:"p",mentor:"park",group_id:"g",email:alice,status:"confirmed"});
    const first=await read();
    expect(first.activity).toHaveLength(3);
    expect(first.activity[0]).toMatchObject({status:"예약 신청",time:"14:30 ~ 15:00"});
    expect(first.activity[1]).toMatchObject({date:"2026-12-29",status:"그룹 신청 확정"});
    expect(first.activity[2]).toMatchObject({event:"spring",status:"대기"});
    expect(JSON.stringify(first)).not.toContain(WAITLIST_NOTE);
    expect(JSON.stringify(first)).not.toContain("@example.test");
    b.hour=15;b.status="confirmed";data.groups[0].status="cancelled";data.requests[0].note="";
    const second=await read();
    expect(second.activity).toHaveLength(2);
    expect(second.activity[0]).toMatchObject({status:"예약 확정",time:"15:30 ~ 16:00"});
    expect(second.activity[1].status).toBe("요청 접수");
    b.status="cancelled";data.requests=[];
    expect((await read()).activity).toEqual([]);
  });
  it("팝업에서 회원별 제목과 일정만 조회하고 같은 행사 신청과 저장 일정을 합친다", async () => {
    const details = async () => (await GET(new Request(endpoint+"?details=1"))).json();
    const {owner} = await read();
    await write(owner, "support:651");
    await write(owner, "event:hidden");
    await write(owner, "event:spring", true, "schedule");
    data.requests.push({email:alice,status:"requested",mentor:"park",details:{event:"spring"},note:"private"});
    expect((await read()).details).toBeUndefined();
    const result = (await details()).details;
    expect(result.saved[0]).toMatchObject({title:"시제품 지원", href:"/support?notice=651"});
    expect(result.calendar).toHaveLength(1);
    expect(result.calendar[0]).toMatchObject({title:"창업 행사", status:"요청 접수"});
    expect(JSON.stringify(result)).not.toMatch(/private|숨긴 행사/);
    account.email=bob;
    expect((await details()).details).toEqual({saved:[],calendar:[]});
    account.email="";
    expect(await details()).toEqual({member:null});
  });

  it("한 계정이 저장할 수 있는 항목 수를 제한한다",async()=>{
    account.email="cap@example.test";
    const {owner}=await read();
    for(let i=0;i<400;i++) keys.add("plaza:"+owner+":liked:support:"+i);
    expect((await write(owner,"support:999999")).status).toBe(422);
    expect((await write(owner,"support:1",false)).status).toBe(200);
  });
});
