import { noticePath } from "@/app/onair/names";
import { getStatus, inPlaza, type Program } from "../catalog";
import type { ProgramIndex, Opportunity } from "./profile";

// 법인 표기와 담당 부서를 제외한 기관명이 완전히 일치할 때만 연결한다.
const key = (s:string) => s.split("/")[0].replace(/\s+/g,"")
  .replace(/^(?:\(재\)|\(주\)|㈜|재단법인|주식회사|사단법인|\(사\))|(?:\(주\)|㈜)$/g,"");

export function agencyPrograms(firms: {name:string}[], programs: Program[], minute:string) {
  const clip=(text:string,max:number)=>text.length>max?text.slice(0,max-1).trimEnd()+"…":text;
  const names = new Map<string,string>();
  for (const f of firms) {
    const id=key(f.name);
    names.set(id, names.has(id) ? "" : f.name);
  }
  const index:ProgramIndex = Object.create(null);
  for (const p of programs) {
    const name=names.get(key(p.agency||"")) || names.get(key(p.host||""));
    if (!name || /평가위원|전문위원|운영기관 모집|주관기관 모집|출자사업|조합 결성|인력 채용/.test(p.name)) continue;
    const summary=(p.benefit||"").split(/\s*\|\s*개요|※|신청방법/)[0].trim();
    if (!/멘토|실증|검증|기술|교육|입주|공간|센터|프로그램|보육|창업지원|창업자|창업기업|지원사업|진출|육성|협업|컨설팅|마케팅|판로|네트워|경진|아카데미|데모데이|액셀|엑셀|이노베이션|제작|캠프|성장|챌린지|포럼|PoC/i.test(p.name+summary)) continue;
    const rows=index[name]??=[];
    // 접수 중인 공고는 광장에서, 광장에 없는 공고는 예전 상세에서 연다
    const url=inPlaza(p,minute)?noticePath(p.id):"/support?notice="+p.id;
    if (rows.some(row=>row.url===url)) continue;
    const status=getStatus(p,minute);
    const record:Opportunity={
      title:p.name, url,
      summary:clip(summary.replace(/[①-⑳]/g," · ").replace(/^[ ·]+/,"").replace(/\s+/g," "),160),
      target:clip(p.target||"",100), period:p.period,
      status: !p.end && p.source?.includes("통합공고") && status !== "접수 예정" ? "일정 확인" : status,
    };
    rows.push(record);
  }
  const rank:Record<Opportunity["status"],number> = {"접수 중":0,"접수 예정":1,"수시 공고":2,"일정 확인":3,"마감":4,"프로그램 소개":5,"운영 사례":6};
  for (const rows of Object.values(index)) rows.sort((a,b)=>rank[a.status]-rank[b.status]);
  return index;
}
