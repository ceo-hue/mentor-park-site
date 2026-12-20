import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { agencyPrograms } from "./agencyPrograms";
import { featured, opportunities, sectorsOf, stageOf } from "./profile";
import type { Data, Firm } from "./finder";
import type { Program } from "../catalog";

const data: Data = JSON.parse(readFileSync("public/support/investors.json","utf8"));
const programs: Program[] = JSON.parse(readFileSync("public/support/programs.json","utf8"));
const first = {id:1,name:"예시벤처스",kinds:["ac"],early:true} satisfies Firm;
const sample = { ...programs[0], name:"멘토링 프로그램", agency:"(주) 예시벤처스/운영팀", host:"시청", start:"202601010900", end:"202602281700" };
const minute="202602101000";

describe("투자사 카드",()=>{
  it("AC 또는 TIPS 여부만으로 시드 투자를 단정하지 않는다",()=>{
    expect(stageOf(first).label).toBe("단계 미확인");
    expect(stageOf({...first,kinds:["tips"]}).label).toBe("단계 미확인");
    expect(stageOf({...first,name:"블루포인트파트너스"}).label).toContain("시리즈 A");
    expect(sectorsOf({...first,fields:["전분야","에너지·환경"]})).toEqual(["에너지·환경"]);
  });
  it("법인 표기와 부서를 정리하되 비슷한 회사나 중복 이름은 연결하지 않는다",()=>{
    expect(agencyPrograms([first],[sample,sample],minute)[first.name]).toHaveLength(1);
    expect(agencyPrograms([first],[{...sample,agency:"예시벤처스파트너스"}],minute)).toEqual({});
    expect(agencyPrograms([first,{name:"주식회사 예시벤처스"}],[sample],minute)).toEqual({});
  });
  it("마감된 공고·모집 중인 공고·투자사 자체 소개를 구분한다",()=>{
    const firm={...first,name:"소풍벤처스"};
    const open={...sample,agency:firm.name};
    const index=agencyPrograms([firm],[open,{...open,id:123456,end:"202602010000"}],minute);
    const items=opportunities(firm,index);
    expect(items[0].status).toBe("접수 중");
    expect(items[1].status).toBe("프로그램 소개");
    expect(items.at(-1)?.status).toBe("마감");
  });
  it("직접 연결한 기관명과 프로그램 소개 링크가 유효한 형식이다",()=>{
    for (const [name,items] of Object.entries(featured)) {
      expect(data.firms.filter(f=>f.name===name)).toHaveLength(1);
      for (const item of items) expect(new URL(item.url).protocol).toBe("https:");
    }
    const index=agencyPrograms(data.firms,programs,minute);
    expect(index["경기창조경제혁신센터"].some(x=>x.title.includes("오픈이노베이션"))).toBe(true);
  });
});
