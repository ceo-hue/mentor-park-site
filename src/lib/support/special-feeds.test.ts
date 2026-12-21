import { describe, it, expect } from "vitest";
import { listings, parseListing } from "./special-feeds";
import { mergeFeed } from "./feed";

const day="20261221";
const [wb]=listings("wbiz",'<a onclick="fnViewDetail(\'890\');"><span class="tit">여성기업종합지원센터 대관안내</span></a>');
describe("기관별 모집 공고",()=>{
  it("상시모집이어도 실제 행사일이 지나면 제외한다",()=>{
    const text="신청기간 2026.01.01 (목) ~ 상시모집 신청방법 지역센터 신청";
    expect(parseListing(wb,text,day)).toMatchObject({id:1000000890,start:"202601010000",target:""});
    expect(parseListing(wb,text+" 일시 : 2026. 10. 21. (수)",day)).toBeNull();
    expect(parseListing(wb,"신청기간 2026.02.31 ~ 상시",day)).toBeNull();
    expect(parseListing(wb,"신청기간 상시 접수 신청방법 방문",day)?.period).toBe("상시 접수");
    expect(parseListing(wb,"신청기간 2026.12.01 ~ 12.23",day)?.end).toBe("202612232359");
    expect(parseListing(wb,"첨부문서 확인",day)).toBeNull();
  });
  it("사회적기업 재정지원 회차 중 최신 글을 확인하고 동일 공고를 갱신한다",()=>{
    const link=(n:number)=>'<a href="subPage.do?menuId=30200&amp;tabId=pbancMainView&amp;fncPbofrSn='+n+'">경기도 사회적기업 사회보험료 지원사업 모집</a>';
    const list=listings("seis",link(12)+link(11));
    expect(list).toHaveLength(1);
    const item=parseListing(list[0],"신청기간 신청기간 2026.12.01 ~ 2026.12.31 공고상태 진행중",day)!;
    expect(item).toMatchObject({end:"202612312359",id:5000000012});
    expect(mergeFeed([item],[item],[],day)).toHaveLength(1);
    expect(mergeFeed([],[item],[{...item,id:123}],day)[0].id).toBe(123);
  });
  it("모집 공고만 읽고 게시판 외부 주소를 따라가지 않는다",()=>{
    const link=(n:number,title:string)=>'<a class="list_text_title" href="https://example.org/?idx='+n+'">'+title+'</a>';
    const list=listings("kovwa",link(11,"여성벤처기업 모집")+link(12,"전문평가위원 모집"));
    expect(list.map(l=>l.url)).toEqual(["https://kovwa.or.kr/94/?bmode=view&idx=11"]);
    expect(()=>listings("kovwa","오류 페이지")).toThrow();
  });
  it("장애인기업센터의 한글 날짜, 신청 자격과 마감 시각을 구분한다",()=>{
    const [row]=listings("debc",'<a href="/cop/bbs/selectBoardArticle.do?bbsId=BIZ_PBANC_BBS&amp;nttId=90564"><div class="title">창업보육실 입주기업 모집</div></a>');
    const html="신청자격: 장애인 예비창업자 나. 신청기간 * 2026년 12월 1일(화) ~ 2026년 12월 22일(화) 17:00 다. 제출서류";
    expect(parseListing(row,html,day)).toMatchObject({target:"장애인 예비창업자",end:"202612221700"});
    expect(parseListing(row,html,"20261223")).toBeNull();
  });
});
