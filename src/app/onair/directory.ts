import type { Plaza, PlazaEvent } from "@/lib/site/onair";
import { noticePath } from "./names";
import { openUntil, openWord, foldSeries, getStatus, inPlaza, noticeMonth } from "@/app/support/catalog";

export const sections = {
  home: "광장", support: "지원사업", event: "프로그램", talk: "커뮤니티", mentor: "멘토링",
} as const;
export type Section = keyof typeof sections;
export const tabs = {...sections, 
  mentoring: "내 멘토링", calendar: "내 일정", saved: "관심", posts: "내 글", history: "내 활동", projects: "내 의뢰", info: "내 정보"};
export type Tab = keyof typeof tabs;
type Program = Plaza["programs"][number];
export type Item = {
  id: string; group: Section; kind: string; title: string; photo: string;
  date: string; place: string; body: string; action: string; href: string;
  event?: PlazaEvent; notice?: Program; shape?: "pmf" | "mentor";
};

// 카드 그림 (포스터가 없는 행사는 포스터 스킨이 덮는다)
const photos = ["/guides/ir/opening.webp","/guides/ir/team.webp","/orbit/dawn.webp"];

export function noticeCard(p:Program, minute:string):Item {
  const status = getStatus(p,minute);
  const word = openWord(p);
  const date = word && status==="접수 중" ? openUntil(word,p.end!,minute) : p.end && status==="접수 중" ? p.end.slice(4,6)+"."+p.end.slice(6,8)+" 마감" : status==="수시 공고" || (status==="접수 예정" && !p.end) ? p.period : status;
  return {id:"support:"+p.id,group:"support",kind:"지원사업",title:p.name,photo:photos[2],
    date,place:[p.region,p.district].filter(Boolean).join(" "),body:p.benefit||p.form,notice:p,
    action:"공고 상세 보기",href:noticePath(p.id)};
}

/** 마감된 공고 모두. 한 사업이 해마다 낸 공고도 저마다 남기고, 본 공고가 있으면 날짜 없는 예고는 뺀다 */
export function closedCards(all:Program[], minute:string):Item[] {
  const closed = all.filter(p=>getStatus(p,minute)==="마감");
  const held = new Set(closed.flatMap(p=>p.end&&p.series?[p.series]:[]));
  return closed.filter(p=>p.end||!p.series||!held.has(p.series)).map(p=>noticeCard(p,minute));
}

export function eventCard(e:PlazaEvent):Item {
  const request = e.tickets?.open;
  const status = request ? "멘토링 접수" : e.ended ? "지난 프로그램" : e.state==="live" ? "진행 중" : "개최 예정";
  return {id:"event:"+e.key,group:"event",kind:status,title:e.name,photo:e.poster||photos[0],event:e,
    date:request && e.ended ? e.tickets!.until.slice(5).replace("-",".")+" 요청 마감" : e.when,
    place:e.place,body:e.line,action:e.ended?"프로그램 기록 보기":"프로그램 안내 보기",href:e.href};
}

export function directory(data:Plaza, minute:string) {
  const events = data.events.filter(e=>e.state!=="past")
    .sort((a,b)=>Number(b.featured)-Number(a.featured)||a.date.localeCompare(b.date)).map(eventCard);
  const past = data.events.filter(e=>e.state==="past").sort((a,b)=>b.date.localeCompare(a.date)).map(eventCard);
  const mentoring:Item[] = data.mentors.length ? [{
    id:"crew",group:"mentor",kind:"멘토링",title:"창업 고민별 1:1 멘토 상담",date:"개별 상담",place:"멘토 "+data.mentors.length+"명",
    body:"사업계획서, IR 피칭, 제품 개발 등 분야별 멘토단",
    photo:photos[1],action:"멘토 선택하기",href:"/?tab=mentor#crew"
  }] : [];
  const support = foldSeries(data.programs.filter(p=>inPlaza(p,minute)).map(p=>({...p,status:getStatus(p,minute)}))).map(p=>noticeCard(p,minute));
  const first = [events[0],mentoring[0],support[0]].filter(Boolean);
  const more = [...events,...support.slice(1,4)].filter(i=>!first.includes(i));
  return {events,past,support,mentoring,home:[...first,...more],
    all:[...events,...mentoring,...past,...support]};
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
const always = new Set(["crew"]);

/** 신청 마감 시각 YYYYMMDDHHmm (없으면 "") */
function deadline(i: Item) {
  if (i.notice) return i.notice.end ?? "";
  if (i.event?.tickets?.open) return i.event.tickets.until.replaceAll("-", "") + "2359";
  return "";
}
function startOf(i: Item) {
  return i.notice ? i.notice.start ?? noticeMonth(i.notice) : (i.event ? i.event.date.replaceAll("-", "") : "");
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

/** 카드에 적을 기관. 자료에 "-"로 비워 둔 칸은 쓰지 않는다 */
/** 카드에 적는 기관. 공공기관이 아니면 먼저 밝힌다 */
export const whoOf = (p: { agency?: string; host?: string; by?: string }) => [p.by, hostOf(p)].filter(Boolean).join(" · ");
export const hostOf = (p: { agency?: string; host?: string }) => [p.agency, p.host].find(name => name && !/^[-–\s]+$/.test(name)) ?? "";
