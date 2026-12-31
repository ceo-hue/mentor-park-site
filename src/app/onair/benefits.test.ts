import { expect, it } from "vitest";
import { grantHighlights } from "@/lib/support/grant-highlights";
import { benefitOf, benefitTypes, curate, deadlineLabel, fieldsOf } from "./benefits";

it("투자유치 보조금과 직접투자, IR 기회를 구분한다",()=>{
  const classify=(benefit:string)=>benefitOf({name:"투자유치 프로그램",form:"직접투자",benefit});
  expect(classify("시설투자비 보조금 지원").type).toBe("grant");
  expect(classify("선발기업 직접투자 검토").label).toBe("직접투자 검토");
  expect(classify("IR 피칭 및 투자 상담").label).toBe("IR·투자 상담");
});
it("보증과 입주공간을 구분하고 지원 조건과 단위를 보존한다",()=>{
  const p={name:"청년창업 특례보증",form:"정책자금·보증",benefit:"특례보증 / - 보증한도 업체당 5천만원 이내 지원 | 개요: 기타"};
  expect(benefitOf(p)).toMatchObject({type:"loan",detail:"보증한도 업체당 5천만원 이내 지원"});
  expect(benefitOf({name:"공유오피스 입주기업 모집",form:"보육·입주공간",benefit:"사무공간 제공"}).type).toBe("space");
  expect(benefitOf({name:"정착지원금",form:"사업화",benefit:"공고문 참조 | 개요: 매출 3억원 이하"}).detail).not.toContain("3억");
});
it("공고 순서와 마감일을 지키고 종류를 분산한다",()=>{
  expect(curate([{type:"grant",id:1},{type:"grant",id:2},{type:"space",id:3}],2).map(i=>i.id)).toEqual([1,3]);
  expect(deadlineLabel("202701012359","202612311200")).toBe("D-1");
  expect(deadlineLabel("202612311300","202612311200")).toBe("오늘 마감");
});

it("임대료 보전과 입주, 투자 연계와 직접투자를 별도로 표시한다",()=>{
  expect(benefitOf({name:"첫 창업 지원",benefit:"임대료 최대 100만원",form:"보육·입주공간"}).label).toBe("임대료 지원");
  expect(benefitOf({name:"창업 보육",benefit:"투자자 매칭",form:"직접투자"}).label).toBe("투자 연계");
  expect(benefitOf({name:"창업 보육",benefit:"보증기금 연계 자금융자 및 보증수수료 지원",form:"정책자금"}).type).toBe("loan");
  expect(benefitOf({name:"시제품",benefit:"연간 최대 20백만원 한도, 소요비용의 60% 지원",form:"사업화"}).detail).toBe("연간 최대 2,000만 원 한도, 소요비용의 60% 지원");
  expect(curate([{type:"grant",detail:"청년 지원"},{type:"space",detail:"사무실 제공"},{type:"grant",detail:"최대 5백만원"}],2).map(x=>x.detail)).toEqual(["최대 5백만원","사무실 제공"]);
});

it("지원 항목을 묶고, 변경 전 공고의 한도를 재사용하지 않는다", () => {
  const name = "소상공인 생애 첫 창업 지원사업";
  const benefit = "임대료 최대 100만원, 경영환경 개선 최대 600만원, 배달료 업체당 최대 10";
  expect(grantHighlights({name, benefit})).toEqual({
    items: ["임대료", "경영환경 개선", "배달료"],
    terms: ["임대료 최대 100만 원", "경영환경 개선비 최대 600만 원"],
  });
  expect(grantHighlights({name, benefit: "임대료 최대 50만원"})).toBeUndefined();
});

it("새 공고의 제공 항목과 지원 한도를 표시하고 자격 요건과 자부담을 제외한다", () => {
  const name = "창업 기업 지원";
  const benefit = "시제품 제작 및 멘토링 지원 / 기업당 최대 500만원 지원 / 신청 대상 연 매출 3억원 이하 | 개요: 5억원";
  expect(grantHighlights({name, benefit})).toEqual({
    items: ["시제품 제작", "멘토링"],
    terms: ["기업당 최대 500만원 지원"],
  });
  for (const text of ["매출 3억원 이하", "자부담 20%", "신청 대상 기업 자본금 5억원", "참가비 10만원"]) {
    expect(benefitOf({name, form: "사업화", benefit: text}).detail).not.toMatch(/\d/);
  }
  expect(grantHighlights({name, benefit: "멘토링 지원 제외"})).toBeUndefined();
});

it("K-Startup의 공식 분류를 카드의 종류로 쓰고, 글에서 읽은 종류로도 찾아진다",()=>{
  const of=(name:string,benefit:string,official:string)=>{const b=benefitOf({name,form:"",benefit,official});return [b.label,...benefitTypes(b.type,benefit,[],b.also)];};
  expect(of("창업보육센터 입주기업 모집","융자 정보 제공","시설·공간·보육")).toEqual(["입주 공간","space"]);
  expect(of("청년창업지원센터 입주스타트업 모집","입주공간 무료","사업화")).toEqual(["사업화","biz","space"]);
  expect(of("팁스 창업기업 지원계획","해외마케팅 최대 1.5억원","사업화")[0]).toBe("사업화");
  expect(benefitOf({name:"도약 지원",form:"사업화패키지",benefit:"공고문 참고"}).label).toBe("사업화");
  expect([fieldsOf({form:"보육·입주공간 · 멘토링·교육"}),fieldsOf({form:"사업화패키지",official:"창업교육"}),fieldsOf({form:"IP·특허"})]).toEqual(["시설·공간·보육, 멘토링·컨설팅·교육","창업교육","IP·특허"]);
});
