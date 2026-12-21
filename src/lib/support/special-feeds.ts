import { periodOf, stageOf, type FeedProgram } from "./feed";

// 공개 게시판의 목록에서 공고 번호만 읽는다. 상세 페이지 주소는 기관별로 고정한다.
export const publicBoards = {
  seis: { name:"사회적기업 통합사업관리시스템", url:"https://www.seis.or.kr/mainPage.do" },
  wbiz: { name:"여성기업종합정보포털", url:"https://www.wbiz.or.kr/notice/bizNew.do" },
  kovwa: { name:"한국여성벤처협회", url:"https://kovwa.or.kr/94" },
  debc: { name:"장애인기업종합지원센터", url:"https://www.debc.or.kr/?fromIntro=1" },
};
type Board = keyof typeof publicBoards;
type Listing = { board: Board; name:string; id:number; url:string };

function plain(html:string) {
  return html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi," ")
    .replace(/<[^>]+>/g," ").replace(/&nbsp;|&#160;/g," ").replace(/&amp;/g,"&")
    .replace(/&#0*39;|&apos;/g,"'").replace(/&quot;/g,'"').replace(/\s+/g," ").trim();
}

export function listings(board:Board, html:string) {
  const rows=new Map<number,Listing>();
  const add=(offset:number, no:string, title:string, url:string)=>{
    if (!/^[1-9]\d{0,8}$/.test(no)) return;
    const id=offset*1_000_000_000+Number(no);
    const name=plain(title).slice(0,200);
    if (name) rows.set(id,{board,id,name,url});
  };
  if (board==="seis") {
    const links=html.replaceAll("&amp;","&").matchAll(/href="(subPage\.do\?menuId=(?:30400&tabId=view&itgrdAplyPbancSn|30200&tabId=pbancMainView&fncPbofrSn)=(\d+))"[^>]*>([^<]{1,400})<\/a>/g);
    for (const [,path,no,title] of links) add(path.includes("fncPbofrSn")?5:4,no,title,"https://www.seis.or.kr/"+path);
  } else if (board==="wbiz") {
    for (const [,no,title] of html.matchAll(/fnViewDetail\('(\d+)'\)[\s\S]{0,600}?<span class="tit">([^<]+)<\/span>/g))
      add(1,no,title,"https://www.wbiz.or.kr/notice/bizNewDetail.do?nttId="+no);
  } else if (board==="kovwa") {
    for (const [,no,title] of html.matchAll(/<a class="list_text_title[^>]*?idx=(\d+)[^>]*>([\s\S]*?)<\/a>/g))
      add(2,no,title,"https://kovwa.or.kr/94/?bmode=view&idx="+no);
  } else {
    for (const [,no,title] of html.matchAll(/href="\/cop\/bbs\/selectBoardArticle\.do\?bbsId=BIZ_PBANC_BBS&(?:amp;)?nttId=(\d+)">\s*<div class="title">([^<]+)/g))
      add(3,no,title,"https://www.debc.or.kr/cop/bbs/selectBoardArticle.do?bbsId=BIZ_PBANC_BBS&nttId="+no);
  }
  if (!rows.size && !/(?:등록된|조회된|진행중인)\s*(?:게시물|공고|사업|자료)이?\s*없/.test(plain(html))) throw Error("공고 목록 형식 확인 필요");
  const rounds=new Set<string>();
  return [...rows.values()].filter(({name,id})=>{
    const title=name.replace(/\s/g,"");
    if (/결과발표|선정(?:결과|기업|자발표)|합격자|채용|입찰|평가위원|설문|의견조사|후보등록|회장선출|안내책자|유공자포상|개막식|신입생/.test(title)) return false;
    if (board==="kovwa" && !/모집|신청|접수|지원사업|참가기업/.test(title)) return false;
    // 재정지원 목록은 최신 회차부터 표시한다. 지난달 동일 사업으로 상세 조회 한도를 소진하지 않는다.
    if (id>=5_000_000_000 && /사회보험료/.test(name)) {
      if (rounds.has(name)) return false;
      rounds.add(name);
    }
    return true;
  }).slice(0,8);
}

const datePattern=/(20\d\d)\s*[.년/-]\s*(\d{1,2})\s*[.월/-]\s*(\d{1,2})(?!\d)\s*[일.]?\s*(?:\([월화수목금토일]\))?\s*(?:(\d{1,2}):(\d\d))?/g;
function dates(text:string) {
  return [...text.matchAll(datePattern)].map(([,y,m,d,h,min])=>{
    const date=y+m.padStart(2,"0")+d.padStart(2,"0");
    const check=new Date(Date.UTC(+y,+m-1,+d));
    if (check.toISOString().slice(0,10).replaceAll("-","")!==date || +h>23 || +min>59) return null;
    return {date, time:h?h.padStart(2,"0")+min:""};
  });
}

export function parseListing(row:Listing, html:string, day:string):FeedProgram|null {
  const {board,name,id,url}=row;
  const body=board==="kovwa"?html.split(/<div class=['"]board_txt_area fr-view['"]>/)[1]?.split("</div>")[0]:html;
  const text=plain(body??"");
  const window=text.match(/(?:(?:신청|접수|모집)\s*기간\s*)+(.{1,115})/)?.[1]
    ?.split(/신청방법|접수방법|공고상태|제출서류|문의처|담당부서|진행중/)[0].trim();
  if (!window || /접수\s*마감|모집\s*종료|신청\s*종료/.test(window)) return null;
  // 같은 해의 마감일에서만 연도 생략을 허용한다. 날짜가 없는 상시 공고는 명시된 문구만 인정한다.
  const expanded=window.replace(/(20\d{2})([^~∼～]*[~∼～]\s*)(?=\d{1,2}\s*[.월/-])/,"$1$2$1.");
  const [from,to]=dates(expanded);
  const rolling=/상시|연중|수시/.test(window);
  if (!from && !/^[*:\s：]*(?:상시|연중|수시)(?:\s*(?:모집|접수|신청))?$/.test(window)) return null;
  if (!to && (!rolling || /[~∼～]\s*\d/.test(window))) return null;
  if (to && (!from || to.date<day || to.date<from.date || !/[~∼～]|부터/.test(window))) return null;
  if (!to && from && from.date.slice(0,4)!==day.slice(0,4)) return null;
  const event=dates(text.match(/(?:일시|행사일)\s*[:：]?\s*(.{1,40})/)?.[1]??"")[0];
  if (event && event.date<day) return null;
  const field=(pattern:RegExp)=> (text.match(pattern)?.[1]??"").trim()
    .replace(/[\w.+-]+@[\w.-]+|\d{2,3}[- ]\d{3,4}[- ]\d{4}/g,"").trim();
  const target=field(/(?:사업대상\s*)+(.{1,300}?)\s*안내사항/) ||
    field(/(?:참가대상|지원대상|신청자격|모집대상)\s*[:：]?\s*(.{2,260}?)(?:\s[가-힣]\.\s|\s\*|신청기간|접수기간|지원내용|모집기간|제출서류)/);
  const region=field(/(?:지원지역\s*)+(\S{2,12})\s+문의처/) || field(/지역 지역 (\S{2,12}) 신청서 구분/);
  const host=field(/(?:주관기관\s*)+(.{2,60}?) 담당부서/);
  const agency=field(/수행기관 수행기관 (.{2,60}?) 지원지역/);
  const benefit=field(/(?:지원내용|지원혜택)\s*[:：]?\s*(.{4,360}?)(?:\s[가-힣]\.\s|신청기간|신청방법|신청자격|문의처|제출서류)/) ||
    field(/(?:안내사항\s*)+(?:사업개요\s*)?(.{4,460}?)\s*(?:담당부서|첨부파일|문의처)/) ||
    field(/신청방법 지역센터 신청 (.{4,160}?) 대관절차/);
  const source=publicBoards[board].name;
  const period=from && to && !from.time && !to.time ? periodOf(from.date+" ~ "+to.date).period : window;
  return {
    id,name,url,seen:day,source,region:region.replace(/^(경기|강원|제주)도$/,"$1")||"",district:"",
    host,agency:agency||host||source,contact:"",target,benefit,stage:stageOf(name+" "+target),
    form:field(/사업구분 사업구분 (\S+) 공고유형/) || (/사회보험료/.test(name)?"사회보험료 지원":/대관/.test(name)?"시설 대관":"기타 지원"),
    period,...(from?{start:from.date+(from.time||"0000")}:{}),
    ...(to?{end:to.date+(to.time||"2359")}:{}),
  };
}

async function page(url:string,signal:AbortSignal) {
  const response=await fetch(url,{cache:"no-store", redirect:"error",signal:AbortSignal.any([signal,AbortSignal.timeout(10000)])});
  if (!response.ok || !response.body) throw Error("HTTP "+response.status);
  const reader=response.body.getReader();
  const decoder=new TextDecoder();
  let html="",size=0;
  for (;;) {
    const {value,done}=await reader.read();
    if (done) return html+decoder.decode();
    size+=value.length;
    if(size>2_000_000) { await reader.cancel(); throw Error("공고 페이지 용량 초과"); }
    html+=decoder.decode(value,{stream:true});
  }
}

export async function collectBoard(board:Board, day:string, signal:AbortSignal) {
  const links=listings(board,await page(publicBoards[board].url,signal));
  const items:FeedProgram[]=[];
  let failed=0;
  for (const row of links) {
    try {
      const item=parseListing(row,await page(row.url,signal),day);
      if (item) items.push(item);
    } catch { failed++; }
  }
  if (failed && failed===links.length) throw Error("상세 공고 조회 실패");
  return {items,failed};
}
