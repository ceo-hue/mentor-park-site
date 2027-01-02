import { describe, expect, it } from "vitest";
import { inPlaza, openUntil, openWord, type Program } from "../support/catalog";
import { noticeCard } from "./directory";
import { defaultGrants, filterGrants, grantOrder, grantPreview, grantRows } from "./grantFilters";

const minute="202612210900";
const base:Program={id:1,name:"사회적기업 나눔보증",target:"(예비)사회적기업, 소셜 벤처",period:"상시",source:"2026 통합공고 p.19",
  benefit:"",url:"",stage:"",form:"",host:"",contact:"",district:"",region:"서울",agency:""};
const records=[base,{...base,id:2,name:"입주자 모집",target:"여성 창업자, 소셜벤처",period:"12월",start:"202612010000",end:"202612222359"},
  {...base,id:3,name:"여성기업종합지원센터 대관안내",target:"",period:"연중 수시"}];
const rows=grantRows(records.map(p=>noticeCard(p,minute)),minute);

describe("광장 지원사업",()=>{
  it("신청 기간과 공고 연도를 확인하고 혜택만 상시인 사업은 제외한다",()=>{
    expect(inPlaza(base,minute)).toBe(true);
    expect(inPlaza(base,"202701010000")).toBe(false);
    for (const change of [{period:"일정 미정"},{period:"’26.1월 ~8월(수 시)"},{period:"‘25.11. (수시)"},{period:"접수 1~2월 (S/W 임차 상시)"},
      {start:"202612220000"},{end:"202612210859"}]) expect(inPlaza({...base,...change},minute)).toBe(false);
    expect(inPlaza({...base,period:"연중 수시 (공실 발생 시)"},minute)).toBe(true);
  });
  it("접수 기간이 없는 과기정통부 공고는 기업이 신청하는 새 공고만 따로 묶는다",()=>{
    const msit=(posted:string,name="AI바우처 공급기업 모집 공고"):Program=>({...base,id:9,name,period:"원문에서 확인",msit:{number:1,posted,department:""}});
    expect(inPlaza(msit("2026-12-10"),minute)).toBe(true);
    expect(inPlaza(msit("2026-11-10"),minute)).toBe(false);
    expect(inPlaza(msit("2026-12-10","AI바우처 지원기업 선정결과 공고"),minute)).toBe(false);
    expect(inPlaza(msit("2026-12-10","집단연구 신규과제 공모"),minute)).toBe(false);
    const sorted=grantOrder(grantRows([msit("2026-12-10"),base].map(p=>noticeCard(p,minute)),minute));
    expect(sorted.map(r=>r.item.id)).toEqual(["support:"+base.id,"support:9"]);
  });
  it("각 토글 건수에는 반대편 선택 조건을 적용한다",()=>{
    const results=filterGrants(rows,{...defaultGrants,benefit:"loan",audience:"소셜벤처"});
    expect(results.filtered.map(r=>r.item.id)).toEqual(["support:1"]);
    expect(results.benefitOptions.find(o=>o.id==="space")?.count).toBe(1);
    expect(results.audienceOptions.find(o=>o.id==="사회적기업")?.count).toBe(1);
    expect(results.audienceOptions.find(o=>o.id==="여성창업·기업")?.count).toBe(0);
    expect(results.rollingCount).toBe(1);
  });
  it("입주와 해외 진출을 함께 제공할 때 양쪽에서 한 번씩 찾을 수 있다",()=>{
    const notice={...base,name:"소셜벤처 육성",benefit:"입주공간, 경영컨설팅, 글로벌 진 출 등 | 개요: 투자연계"};
    const multi=grantRows([noticeCard(notice,minute)],minute);
    for(const benefit of ["space","global","training"] as const) {
      expect(filterGrants(multi,{...defaultGrants,audience:"소셜벤처",benefit}).filtered).toHaveLength(1);
    }
    expect(filterGrants(multi,{...defaultGrants,benefit:"investment"}).filtered).toHaveLength(0);
  });

  it("기관명을 자격으로 쓰지 않고 검색어와 상시 토글을 함께 적용한다",()=>{
    expect(filterGrants(rows,{...defaultGrants,audience:"여성창업·기업"}).filtered).toHaveLength(1);
    expect(filterGrants(rows,{...defaultGrants,audience:"여성벤처"}).filtered).toHaveLength(0);
    expect(filterGrants(rows,{...defaultGrants,rolling:true},"소셜 벤처").filtered).toHaveLength(1);
    expect(grantPreview([rows[1],rows[0]],1)[0].rolling).toBe(true);
  });
  it("지역을 고르면 그 지역만 나오고 전국 사업은 함께 볼 때만 더한다",()=>{
    const list=grantRows([base,{...base,id:4,region:"광주 · 전남"},{...base,id:5,region:"전국"}].map(p=>noticeCard(p,minute)),minute);
    const ids=(change:object)=>filterGrants(list,{...defaultGrants,...change}).filtered.map(r=>r.item.id);
    expect(ids({region:"전남"})).toEqual(["support:4"]);
    expect(ids({region:"전남",nation:true})).toEqual(["support:4","support:5"]);
    // 지도에서 시·군·구까지 들어가면 그곳의 공고만
    expect(ids({region:"전남",district:"없는 군"})).toEqual([]);
    expect(ids({region:"전남",district:"없는 군",nation:true})).toEqual(["support:5"]);
    expect(filterGrants(list,defaultGrants).regionOptions.find(o=>o.id==="광주")?.count).toBe(1);
  });

  it("마감이 가까운 순서로 놓고 상시 사업은 맨 뒤에 둔다",()=>{
    expect(grantOrder(rows).map(r=>r.undated)).toEqual([false,true,true]);
  });
  it("받아 온 기관으로 고르면 다른 칸의 건수도 그 기관만 센다",()=>{
    const list=grantRows([{...base,id:1,source:"K-Startup (자동 수집 2027-01-01)"},{...base,id:2,region:"서울",source:"소상공인24 · 유관기관"},{...base,id:3,source:"소상공인24 · 소진공"}].map(p=>noticeCard(p,minute)),minute);
    const all=filterGrants(list,defaultGrants), one=filterGrants(list,{...defaultGrants,origin:"sbiz24"});
    expect([...all.originCounts]).toEqual([["kstartup",1],["sbiz24",2]]);
    expect([one.filtered.length,one.regionOptions[0].count,one.rollingCount,one.active,[...one.originCounts]]).toEqual([2,2,2,true,[["kstartup",1],["sbiz24",2]]]);
    expect([...filterGrants(list,{...defaultGrants,region:"서울"}).originCounts][0]).toEqual(["kstartup",base.region==="서울"?1:0]);
  });
  it("핀을 꽂으면 그 기관의 공고에서만 고르고 세며, 한 기관만 볼 때는 핀을 쓰지 않는다",()=>{
    const list=grantRows([{...base,id:1,region:"서울",source:"K-Startup (자동 수집 2027-01-01)"},{...base,id:2,region:"서울",source:"소상공인24 · 유관기관"},{...base,id:3,region:"부산",source:"소상공인24 · 소진공"}].map(p=>noticeCard(p,minute)),minute);
    const ids=(change:object,pins?:("kstartup"|"sbiz24"|"mss")[])=>filterGrants(list,{...defaultGrants,...change},"",undefined,pins).filtered.map(r=>r.item.notice!.id);
    expect([ids({region:"서울"}),ids({region:"서울"},[]),ids({region:"서울"},["sbiz24"]),ids({region:"서울"},["kstartup","sbiz24"]),ids({region:"서울"},["mss"])]).toEqual([[1,2],[1,2],[2],[1,2],[]]);
    expect(filterGrants(list,defaultGrants,"",undefined,["sbiz24"]).regionOptions.filter(o=>o.count).map(o=>[o.id,o.count])).toEqual([["all",2],["서울",1],["부산",1]]);
    expect(ids({origin:"kstartup"},["sbiz24"])).toEqual([1]);
  });
  it("창업 기간으로 예비, 초기, 도약기 창업자가 자기 공고를 찾는다",()=>{
    const groups=(change:Partial<Program>)=>grantRows([noticeCard({...base,name:"입주기업 모집",...change},minute)],minute)[0].groups;
    expect(groups({target:"창업 7년 이내 기업"})).toEqual(["초기창업기업","도약기 창업기업"]);
    expect(groups({target:"예비 및 설립 3년 미만 창업자"})).toEqual(["예비창업자","초기창업기업"]);
    expect(groups({target:"소상공인"})).toEqual(["소상공인"]);
    // K-스타트업 공고는 받아 올 때 정한 창업 기간을 따른다
    expect(groups({official:"사업화",stage:"예비 · 도약",target:"스타트업"})).toEqual(["예비창업자","도약기 창업기업"]);
    expect(groups({official:"사업화",stage:"초기",target:"39세 이하 대표 / 제외 대상: 소상공인, 외국인"})).toEqual(["초기창업기업","청년"]);
    expect(groups({official:"인력",stage:"초기",name:"청년일자리도약장려금 참여기업",target:"「중소기업기본법」에 따른 기업 · 청년: 만 34세 이하"})).toEqual(["초기창업기업"]);
  });
  it("날짜를 적은 상시 모집은 상시로도 찾고, 순서는 날짜를 따른다",()=>{
    const dated={...base,start:"202608070000",end:"202612312359",target:"기업"};
    const word=(change:Partial<Program>)=>openWord({...dated,...change});
    expect(["입주기업 상시모집 안내","(상시) 입주기업 모집","입주기업 모집공고(상시)"].map(name=>word({name}))).toEqual(["상시","상시","상시"]);
    expect([word({name:"입주기업 모집공고(수시모집)"}),word({name:"멘토링",benefit:"신청 기한 : 상시 (예산 소진 시 마감)"})]).toEqual(["수시","상시"]);
    for(const name of ["상시 컨설팅 1월 참가자 모집","창업가 모집(상시멘토링 모집)","1:1 상시 상담 기업 모집"]) expect(word({name})).toBeUndefined();
    expect(openWord({...base,name:"상시 모집"})).toBeUndefined();
    const list=[{...dated,name:"입주기업 상시 모집"},{...dated,id:9,name:"입주기업 모집"}].map(p=>noticeCard(p,minute));
    expect(list.map(i=>i.date)).toEqual(["상시 · 12.31까지","12.31 마감"]);
    expect(openUntil("수시","202804302359",minute)).toBe("수시 · 28.04.30까지");
    const rolling=filterGrants(grantRows(list,minute),{...defaultGrants,rolling:true}).filtered;
    expect(rolling.map(r=>r.item.id)).toEqual(["support:1"]);
    expect(rolling[0].undated).toBe(false);
  });
});
