import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ProjectAssignment, ProjectMailRecord } from "../inquiries";
import type { QueuedMail } from "../mailQueue";
import type { AnyStore } from "../store";
import { deliverNow } from "../mailWorker";
import { withNotice } from "../project-alerts";
import { captureMails } from "./send";
import { sendQuote } from "../quote";
import { queueProjectMail, queueQuoteMail } from "./project";

const mock=vi.hoisted(()=>({email:vi.fn(),get:vi.fn(),fail:false}));
vi.mock("../auth",()=>({mentorLoginEmail:mock.email}));
vi.mock("../store",()=>({getStore:mock.get,mentorsReady:async()=>{},ifMissing:()=>null}));
vi.mock("../mail",async()=>{
  const { send }=await import("./send");
  return {sendMail:(...args:Parameters<typeof send>)=>mock.fail?false:send(...args)};
});

const owner="park-yonggeun", a="lee-kyungsun", b="park-gitaek", c="kim-sunok";
const email=(slug:string)=>slug+"@example.test";
let q:ProjectMailRecord;
let store:AnyStore;
let queue:QueuedMail[];
function change(members:string[],phase?:ProjectAssignment["phase"],update?:string) {
  const prev=q.details?.assignment;
  const next=withNotice(prev,{members,version:(prev?.version??0)+1,at:new Date().toISOString(),phase,update});
  if(next) q.details={...q.details,assignment:next};
  return next;
}
beforeEach(()=>{
  mock.fail=false;
  mock.email.mockImplementation(({slug})=>email(slug));
  queue=[];
  q={id:"a8c72554-ffff-4000-8000-000000000001",mentor:owner,email:"client@example.test",
    details:{topics:["B2B 영업"],mode:"공동 실행형",link:"https://private.example.test",
      previousNotes:[{mentor:a,note:"비공개 메모"}]}};
  const db:Pick<AnyStore,"enqueueMail"|"getProjectForMail"|"listSiteOverrides"|"updateQueuedMail">={
    getProjectForMail:async()=>q,
    listSiteOverrides:async()=>[],
    enqueueMail:async input=>{
      if(queue.some(row=>row.dedupe===input.dedupe)) return false;
      queue.push({...input,status:"scheduled",error:"",sent_at:null,created_at:"",tries:0});
      return true;
    },
    updateQueuedMail:async(id,patch,opts)=>{
      const row=queue.find(r=>r.id===id);
      if(!row || (opts?.mentor&&opts.mentor!==row.mentor) || (opts?.from&&opts.from!==row.status)) return null;
      Object.assign(row,patch);
      return {...row};
    },
  };
  store=db as AnyStore;
  mock.get.mockReturnValue(store);
});
const deliver=async(ids:string[])=>captureMails(()=>Promise.all(ids.map(id=>deliverNow(id,owner,"https://example.test"))));

describe("프로젝트 자동 안내메일",()=>{
  it("의뢰인과 각 멘토에게 역할별로 한 통만 보내고 원문 자료와 메모를 제외한다",async()=>{
    change([a,b,c],"진행 중","발표 <자료> 준비");
    const {ids}=await queueProjectMail(store,q);
    expect(ids).toHaveLength(4);
    expect((await queueProjectMail(store,q,true)).ids).toEqual([]);
    const sent=await deliver([...ids,...ids]);
    expect(sent.map(m=>m.to).sort()).toEqual([q.email,email(a),email(b),email(c)].sort());
    expect(queue.every(row=>row.status==="sent")).toBe(true);
    for(const m of sent){
      expect(m.html).not.toContain("비공개 메모");
      expect(m.html).not.toContain("private.example.test");
      if(m.to===q.email){
        expect(m.html).toContain("발표 &lt;자료&gt; 준비");
        expect(m.html).toContain("내 의뢰 확인하기");
        expect(m.html).toContain("진행 중");
        expect(m.html).toContain("이경선");
      }else{
        expect(m.html).not.toContain(q.email);
        expect(m.html).not.toContain("발표 &lt;");
        expect(m.html).toContain("멘토 문의함 열기");
        expect(m.subject).toContain(m.to===email(a)?"담당 멘토":"프로젝트팀");
      }
    }
  });
  it("팀원 순서는 무시하고 단계·안내 변경은 의뢰인에게만, 역할이 바뀌면 해당 멘토에게도 보낸다",async()=>{
    change([a,b,c]);
    expect(change([a,c,b],"팀 배정")).toBeNull();
    change([a,b,c],"진행 중");
    expect((await queueProjectMail(store,q)).ids).toHaveLength(1);
    change([a,b,c],"진행 중","다음 주 미팅");
    expect((await queueProjectMail(store,q)).ids).toHaveLength(1);
    change([b,a,c],"진행 중");
    expect((await queueProjectMail(store,q)).ids).toHaveLength(3);
    expect(queue.map(r=>r.to_email)).toEqual([q.email,q.email,q.email,email(b),email(a)]);
  });
  it("발송 직전 재확인으로 오래된 의뢰 안내와 제외된 멘토의 알림만 취소한다",async()=>{
    change([a,b]);
    const first=await queueProjectMail(store,q);
    change([a,c]);
    const second=await queueProjectMail(store,q);
    expect((await deliver([...first.ids,...second.ids])).map(r=>r.to).sort()).toEqual([email(a),email(c),q.email].sort());
    change([]);
    const released=await queueProjectMail(store,q);
    const sent=await deliver(released.ids);
    expect(sent).toHaveLength(1);
    expect(sent[0].html).toContain("재배정 대기");
    expect(sent[0].html).not.toContain("이경선");
  });
  it("연락처 누락 시 공용 주소를 사용하지 않고 보완 후 누락분만 등록한다",async()=>{
    change([a,b]);
    mock.email.mockImplementation(({slug})=>slug===a?null:email(slug));
    expect((await queueProjectMail(store,q)).missing).toBe(1);
    mock.email.mockImplementation(({slug})=>email(slug));
    expect((await queueProjectMail(store,q,true)).ids).toHaveLength(1);
    expect(queue.map(r=>r.to_email)).toEqual([q.email,email(b),email(a)]);
    mock.email.mockReturnValue("changed@example.test");
    expect((await deliver(queue.map(r=>r.id))).map(r=>r.to)).toEqual([q.email]);
  });
  it("메일 전송 실패 시 기존 예약 발송기가 재시도하고 3회 실패를 기록한다",async()=>{
    change([a]);
    const {ids}=await queueProjectMail(store,q);
    mock.fail=true;
    for(const expected of ["retry","retry","failed"]){
      expect(await deliverNow(ids[0],owner)).toBe(expected);
    }
    expect(queue[0]).toMatchObject({tries:3,status:"failed"});
  });
  it("견적은 의뢰인에게, 답변은 운영 담당자에게만 보내고 같은 차수는 한 번만 보낸다",async()=>{
    const quote=sendQuote(undefined,{items:[{name:"조사",amount:2_500_000}],vat:"add",valid:"2999-01-01",memo:""},"t");
    q.details={...q.details,quote};
    const first=await queueQuoteMail(store,q);
    expect(first?.ids).toHaveLength(1);
    expect((await queueQuoteMail(store,q))?.ids).toEqual([]);
    const [mail]=await deliver(first!.ids);
    expect(mail.to).toBe(q.email);
    expect(mail.html).toContain("2,750,000원");
    expect(mail.html).toContain("견적 확인하기");
    q.details={...q.details,quote:{...quote,version:2,status:"changes",request:"<범위>를 줄여 주세요"}};
    const [answer]=await deliver((await queueQuoteMail(store,q))!.ids);
    expect(answer.to).toBe(email(owner));
    expect(answer.html).toContain("&lt;범위&gt;를 줄여 주세요");
  });
  it("보내기 전에 회수하거나 새로 보낸 견적의 메일은 취소한다",async()=>{
    const quote=sendQuote(undefined,{items:[{name:"조사",amount:1000}],vat:"none",valid:"2999-01-01",memo:""},"t");
    q.details={...q.details,quote};
    const old=await queueQuoteMail(store,q);
    q.details={...q.details,quote:sendQuote(quote,quote,"t2")};
    expect(await deliver(old!.ids)).toEqual([]);
    const next=await queueQuoteMail(store,q);
    q.details={...q.details,quote:{...q.details.quote!,status:"withdrawn"}};
    expect(await deliver(next!.ids)).toEqual([]);
  });
});
