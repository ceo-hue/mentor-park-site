export const sections = ["광장", "행사·교육", "멘토링", "지원사업", "PMF 참여", "실무 자료"] as const;
export type Section = typeof sections[number];
export type Mentor = { name: string; title: string; photo: string; tags: string[]; slug: string };
export type Item = {
  id: string; group: Exclude<Section,"광장">; kind: string; title: string; photo: string;
  date: string; place: string; audience: string; body: string; action: string;
  mentor?: number; url?: string; shape?: "pmf" | "mentor" | "event";
};

// Fixed editorial fixtures for the prototype, independent of public registration data.
export const programs: Item[] = [
  { id:"pitch", group:"행사·교육", kind:"교육", title:"5분 IR 피칭과 투자자 질의응답", date:"12.22 (화) 14:00", place:"서울 강남", photo:"/guides/ir/opening.webp",
    audience:"투자 유치를 준비하는 초기 창업팀", body:"발표 자료를 가져와 5분간 발표하고, 투자자가 궁금해할 질문에 답하는 연습을 합니다.", action:"교육 신청", mentor:0 },
  { id:"mvp", group:"멘토링", kind:"멘토링", title:"바이브 코딩으로 첫 MVP 만들기", date:"12.23 (수) 15:00", place:"온라인", photo:"/guides/ir/team.webp",
    audience:"시제품을 준비하는 예비 창업자", body:"아이디어를 검증할 핵심 기능을 하나 고르고, 직접 작동하는 첫 화면을 멘토와 함께 만들어 봅니다.", action:"멘토링 요청", mentor:3 },
  { id:"seoul", group:"지원사업", kind:"지원사업", title:"2027 서울 초기 창업팀 입주 모집", date:"12.28 (월) 마감", place:"서울 관악", photo:"/orbit/dawn.webp",
    audience:"창업 3년 이내 기업", body:"팀 규모에 맞는 입주 공간과 창업 지원 프로그램을 확인하세요.", action:"공고 일정 담기" },
  { id:"pmf", group:"PMF 참여", kind:"PMF", title:"첫 고객을 만나는 PMF 인터뷰 실습", date:"01.07 (목) 10:00", place:"온라인", photo:"/orbit/sky.webp",shape:"pmf",
    audience:"첫 고객을 찾는 예비·초기 창업팀", body:"고객이 최근에 제품을 선택한 상황을 떠올릴 수 있도록 인터뷰 질문을 설계합니다.", action:"실습 신청",mentor:1 },
  { id:"demo", group:"행사·교육", kind:"네트워킹", title:"2027 스타트업 데모데이", date:"01.14 (목) 14:00", place:"서울 성수", photo:"/guides/ir/closing.webp",
    audience:"초기 창업팀과 투자자", body:"스타트업의 신제품 발표를 듣고, 발표 팀과 투자자가 한자리에 모이는 네트워킹에 참여하세요.", action:"행사 참가 신청", mentor:0 },
  { id:"plan", group:"멘토링", kind:"멘토링", title:"사업계획서 1:1 집중 멘토링", date:"01.15 (금) 16:00", place:"온라인", photo:"/orbit/sky.webp",shape:"mentor",
    audience:"정부지원사업 신청을 준비하는 창업자", body:"고객의 문제와 해결 방법이 사업계획서에 드러나는지 검토합니다. 초안을 준비해 주세요.", action:"멘토링 요청",mentor:2 },
];
export const guides: Item[] = [
  { id:"ir", group:"실무 자료", kind:"실무 가이드", title:"투자자가 읽는 IR 덱 구성법", date:"IR 피칭",place:"가이드",photo:"/guides/ir/opening.webp",
    audience:"투자 유치를 준비하는 창업팀",body:"발표 흐름에 맞춰 장표마다 전달할 메시지를 정리해 보세요.", action:"실무 자료 보기",url:"/events/learn" },
  { id:"mag", group:"실무 자료", kind:"매거진", title:"제품·시장 적합성 이해하기", date:"PMF",place:"매거진",photo:"/guides/ir/interview.webp",
    audience:"제품 기획 단계의 창업자",body:"고객이 원하는 결과를 얻는 데 내 제품은 얼마나 도움이 될까요?",action:"매거진 읽기",url:"/pmf/magazine" },
];

export const destinations: Partial<Record<Section, [string, string][]>> = {
  "행사·교육": [["지난 행사 기록", "/onair#record-title"]],
  "멘토링": [["전체 멘토단", "/onair#crew"], ["내 멘토링", "/mentoring/company"]],
  "지원사업": [["정부지원사업 검색", "/support"], ["투자사", "/?tab=support&group=investors"]],
  "PMF 참여": [["자가 진단", "/universe/pmf"], ["인터뷰 네트워크", "/mentoring/pmf"], ["매거진", "/pmf/magazine"]],
};
export const features = [
  { id:"demo", title:["2027 스타트업","데모데이"], line:"투자자와 초기 창업팀이 만나는 자리", badge:"참가자 모집" },
  { id:"plan", title:["사업계획서","1:1 집중 멘토링"], line:"사업계획서 초안을 멘토와 함께 검토하세요.", badge:"멘토링 모집" },
  { id:"pmf", title:["첫 고객을 만나는","PMF 인터뷰 실습"], line:"고객의 선택을 이해하는 질문을 만들어 보세요.", badge:"참여 팀 모집" },
];
