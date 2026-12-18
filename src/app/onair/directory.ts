import type { Plaza, PlazaEvent } from "@/lib/site/onair";
import { getStatus, type Program } from "@/app/support/catalog";

export const sections = {
  home: "광장", event: "행사·교육", mentor: "멘토링", support: "지원사업", pmf: "PMF 참여",
} as const;
export type Section = keyof typeof sections;
export const tabs = {...sections, saved: "관심", calendar: "내 일정", search: "검색"};
export type Tab = keyof typeof tabs;
export const categories = Object.keys(sections) as Section[];
export type Item = {
  id: string; group: Section; kind: string; title: string; photo: string;
  date: string; place: string; body: string; action: string; href: string;
  event?: PlazaEvent; notice?: Program; shape?: "pmf" | "mentor";
};
export const links: Partial<Record<Tab, [string,string][]>> = {
  event: [["3D 행사 은하", "/universe/event"], ["교육 자료", "/events/learn"]],
  mentor: [["멘토 찾기", "#crew"], ["내 멘토링", "/mentoring/company"], ["프로젝트 의뢰", "/mentoring/inquiry"]],
  support: [["지원사업 브레인", "/support"], ["투자자 찾기", "/support/investors"], ["사업계획서 상담", "/onair?tab=mentor#crew"]],
  pmf: [["자가 진단", "/universe/pmf"], ["인터뷰 네트워크", "/mentoring/pmf"], ["매거진", "/pmf/magazine"]],
};

const photos = ["/guides/ir/opening.webp","/guides/ir/team.webp","/orbit/dawn.webp","/guides/ir/closing.webp"];
const guides: Item[] = [
  ["ir","투자자를 위한 IR 덱 구성법","IR 피칭","투자자가 궁금해하는 질문에 맞춰 IR 덱 11장을 구성해 보세요."],
  ["vibe-coding","바이브 코딩으로 첫 MVP 만들기","MVP 개발","아이디어를 검증할 최소한의 기능을 정하고 시제품을 설계하세요."],
  ["business-plan","사업계획서 작성법","정부지원사업","문제 인식부터 실현 가능성, 성장 전략, 팀 구성까지 정리하세요."],
  ["pmf","고객 검증 실험 설계하기","PMF 검증","제품이 고객의 선택을 받는지 확인할 실험을 설계하세요."],
].map(([id,title,date,body],i)=>({
  id:"guide:"+id, group:"event", kind:"교육 자료", title, date, body, photo:photos[i], place:"워크북",
  action:"워크북 열기", href:"/events/learn#"+id,
}));
const pmf: Item[] = [
  {id:"diagnosis", group:"pmf", kind:"PMF", title:"우리 제품의 PMF 자가 진단", date:"고객 검증", place:"세 가지 질문", body:"고객은 어떤 상황에서 제품을 선택할까요? 지금 검증할 가설을 정리하세요.",action:"진단 시작", href:"/universe/pmf",shape:"pmf",photo:"/orbit/sky.webp"},
  {id:"interview",group:"pmf",kind:"PMF",title:"고객 인터뷰 네트워크",date:"고객 인터뷰",place:"참여 안내",body:"창업자의 고객 검증을 위한 인터뷰 네트워크를 살펴보세요.",action:"참여 방법 보기",href:"/mentoring/pmf",photo:"/guides/ir/interview.webp"},
  {id:"magazine",group:"pmf",kind:"매거진",title:"제품·시장 적합성 이해하기",date:"PMF",place:"매거진",body:"고객이 원하는 결과를 얻는 데 내 제품은 얼마나 도움이 될까요?",action:"매거진 읽기",href:"/pmf/magazine",photo:"/guides/ir/closing.webp"},
];

export function noticeCard(p:Program, minute:string):Item {
  const status = getStatus(p,minute);
  const date = p.end && status==="접수 중" ? p.end.slice(4,6)+"."+p.end.slice(6,8)+" 마감" : status;
  return {id:"support:"+p.id,group:"support",kind:"지원사업",title:p.name,photo:photos[2],
    date,place:[p.region,p.district].filter(Boolean).join(" "),body:p.benefit||p.form,notice:p,
    action:"공고 상세 보기",href:"/support?notice="+p.id};
}

export function eventCard(e:PlazaEvent):Item {
  const request = e.tickets?.open;
  const status = request ? "멘토링 접수" : e.ended ? "지난 행사" : e.state==="live" ? "진행 중" : "개최 예정";
  return {id:"event:"+e.key,group:"event",kind:status,title:e.name,photo:e.poster||photos[0],event:e,
    date:request && e.ended ? e.tickets!.until.slice(5).replace("-",".")+" 요청 마감" : e.when,
    place:e.place,body:e.line,action:e.ended?"행사 기록 보기":"행사 안내 보기",href:e.href};
}

export function directory(data:Plaza, minute:string) {
  const events = data.events.filter(e=>e.state!=="past")
    .sort((a,b)=>Number(b.featured)-Number(a.featured)||a.date.localeCompare(b.date)).map(eventCard);
  const past = data.events.filter(e=>e.state==="past").sort((a,b)=>b.date.localeCompare(a.date)).map(eventCard);
  const mentoring:Item[] = data.mentors.length ? [{
    id:"crew",group:"mentor",kind:"멘토링",title:"창업 고민별 1:1 멘토 상담",date:"개별 상담",place:"멘토 "+data.mentors.length+"명",
    body:"사업계획서, IR 피칭, 제품 개발 등 분야별 멘토의 이력을 확인하고 상담을 요청하세요.",
    photo:photos[1],action:"멘토 선택하기",href:"/onair?tab=mentor#crew"
  }] : [];
  const support = data.programs.filter(p=>getStatus(p,minute)==="접수 중").map(p=>noticeCard(p,minute));
  const first = [events[0]??guides[0],mentoring[0],support[0],pmf[0]].filter(Boolean);
  const more = [...events,...guides,...pmf,...support.slice(1,4)].filter(i=>!first.includes(i));
  return {events,past,support,mentoring,pmf,guides,home:[...first,...more],
    all:[...events,...mentoring,...pmf,...guides,...past,...support]};
}

export function matches(text:string,query:string){
  const clean=(v:string)=>v.toLowerCase().replace(/[\s·ㆍ‧-]/g,"");
  const source=clean(text);
  return query.trim().split(/\s+/).every(word=>source.includes(clean(word)));
}

export function relatedMentors(data:Plaza,item:Item) {
  if(item.event) return data.mentors.filter(m=>item.event!.mentors.includes(m.slug));
  const text = [item.title,item.body,item.notice?.form].join(" ");
  const interests = /IR|투자|피칭/i.test(text) ? /IR|투자|피칭/i :
    /PMF|고객|인터뷰/.test(text) ? /PMF|소비자 조사|고객/ :
    /MVP|개발|시제품/.test(text) ? /개발|시제품|코딩/ : /사업계획서/;
  return data.mentors.filter(m=>interests.test(m.tags.join(" "))).slice(0,2);
}

/** 프로그램 찾기: 위쪽 메뉴(분야)와 겹치지 않게 '지금 상태'로 고른다 */
export const statusFilters = { home: "전체", open: "지금 신청 가능", closing: "마감 임박", soon: "곧 열림" } as const;
export type StatusFilter = keyof typeof statusFilters;
// 날짜 없이 언제든 신청할 수 있는 것
const always = new Set(["crew", "diagnosis", "interview"]);

/** 신청 마감 시각 YYYYMMDDHHmm (없으면 "") */
function deadline(i: Item) {
  if (i.notice) return i.notice.end ?? "";
  if (i.event?.tickets?.open) return i.event.tickets.until.replaceAll("-", "") + "2359";
  return "";
}
function startOf(i: Item) {
  return i.notice?.start ?? (i.event ? i.event.date.replaceAll("-", "") : "");
}
function plusDays(minute: string, days: number) {
  const at = Date.UTC(+minute.slice(0, 4), +minute.slice(4, 6) - 1, +minute.slice(6, 8), +minute.slice(8, 10), +minute.slice(10, 12));
  return new Date(at + days * 86_400_000).toISOString().slice(0, 16).replace(/\D/g, "");
}
const openNow = (i: Item, minute: string) =>
  i.notice ? getStatus(i.notice, minute) === "접수 중"
  : i.event ? Boolean(i.event.tickets?.open) || (i.event.state === "live" && !i.event.ended)
  : always.has(i.id);
const byDeadline = (a: Item, b: Item) => (deadline(a) || "9").localeCompare(deadline(b) || "9");

export function byStatus(items: Item[], filter: StatusFilter, minute: string) {
  if (filter === "open") return items.filter(i => openNow(i, minute)).sort(byDeadline);
  if (filter === "closing") {
    const limit = plusDays(minute, 7);
    return items.filter(i => openNow(i, minute) && deadline(i) && deadline(i) <= limit).sort(byDeadline);
  }
  if (filter === "soon") {
    return items.filter(i => i.notice ? getStatus(i.notice, minute) === "접수 예정"
      : i.event ? i.event.state === "upcoming" && !i.event.tickets?.open : false)
      .sort((a, b) => startOf(a).localeCompare(startOf(b)));
  }
  return items;
}

/** 분야별 멘토: 멘토의 전문 분야 태그로 묶는다 */
export const mentorFields = [
  { label: "사업계획서", pattern: /사업계획서|창업지원사업|정부지원/ },
  { label: "투자·IR", pattern: /IR|투자|피치|팁스|액셀러/i },
  { label: "기술·제품", pattern: /기술|반도체|소부장|AI|시제품|코딩|MVP|개발/i },
  { label: "마케팅·브랜딩", pattern: /마케팅|브랜딩|소비재|콘텐츠|시장 진입/ },
  { label: "고객 검증·PMF", pattern: /PMF|소비자 조사|고객|검증/i },
  { label: "창업 보육·컨설팅", pattern: /창업 멘토링|창업 역량|보육|재창업|컨설팅|ESG/ },
] as const;
export const fieldsOf = (tags: string[]): string[] => mentorFields.filter(f => f.pattern.test(tags.join(" "))).map(f => f.label);
