import { PROJECT_MODES, PROJECT_TOPICS } from "@/lib/mentoring/inquiries";

export const modes = [
  { name: PROJECT_MODES[0], text: "전문가가 전략을 검토하고 실행 계획을 제안합니다. 실제 업무는 창업팀이 진행합니다." },
  { name: PROJECT_MODES[1], text: "창업팀과 전문가가 역할을 나눠 실행하고, 결과를 함께 검토하며 다음 단계를 정합니다." },
  { name: PROJECT_MODES[2], text: "전담팀이 합의한 업무를 맡아 진행합니다. 창업팀은 주요 결정을 내리고 결과물을 확인합니다." },
] as const;

export const packages = [
  { name:"법인 설립", topic:"법인 설립", color:"#82caff", icon:"M3 9h18L12 3 3 9Zm3 3v6m6-6v6m6-6v6M3 21h18",
    tasks:["법인 설립 전 확인할 사항과 준비 일정을 정리합니다.", "창업팀과 설립에 필요한 자료를 정리하고 전문가 상담을 준비합니다.", "설립 준비 일정과 자료를 관리하고 등기·세무 업무는 해당 전문가와 조율합니다."] },
  { name:"PMF 검증", topic:"PMF·고객 검증", color:"#56f1d6", icon:"M4 17l6-6 4 4 6-9M15 6h5v5M3 4v17h18",
    tasks:["목표 고객과 검증할 가설을 점검하고 인터뷰 질문을 제안합니다.", "함께 고객을 인터뷰하고 제품을 선택하거나 포기한 이유를 분석합니다.", "고객 조사와 인터뷰를 진행하고 제품 개선 우선순위를 보고서로 제공합니다."] },
  { name:"PoC·MVP", topic:"MVP·바이브 코딩", color:"#7fa9ff", icon:"m12 2 9 5v10l-9 5-9-5V7l9-5Zm0 10 9-5m-9 5L3 7m9 5v10",
    tasks:["기술 검증 범위와 첫 제품에 필요한 핵심 기능을 정리합니다.", "핵심 기능을 함께 구현하고 실제 사용자 반응을 확인합니다.", "합의한 기능의 시제품을 제작하고 테스트 결과와 함께 전달합니다."] },
  { name:"B2B 영업", topic:"B2B 영업", color:"#ffbf83", icon:"M3 20v-2a6 6 0 0 1 12 0v2M9 4a3.5 3.5 0 1 0 .01 0M16 5a3.5 3.5 0 0 1 0 7m1 2a5 5 0 0 1 4 5v1",
    tasks:["목표 기업의 구매 절차를 분석하고 영업 제안서와 접촉 전략을 검토합니다.", "잠재 고객사를 함께 선정하고 제안서 작성부터 첫 미팅 준비까지 진행합니다.", "대상 기업을 조사해 합의한 범위에서 제안과 미팅 조율을 진행하고 반응을 정리합니다."] },
  { name:"사업 제휴", topic:"사업 제휴", color:"#ff99cc", icon:"M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2m3 4a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2",
    tasks:["서로에게 필요한 자원과 제휴 조건을 검토합니다.", "협력사 후보를 선별하고 양측의 역할을 담은 공동사업 제안서를 함께 만듭니다.", "협력사 발굴과 제안, 협의 일정을 관리하고 쟁점과 후속 과제를 정리합니다."] },
  { name:"IR·투자유치", topic:"IR·투자 유치", color:"#c29aff", icon:"M3 4h18M5 4v12h14V4M8 12l3-3 2 2 3-4m-4 9v5m-4 0h8",
    tasks:["투자자 관점에서 IR 자료의 논리와 수치, 예상 질문을 검토합니다.", "창업팀의 사업 지표를 바탕으로 발표 자료를 함께 만들고 피칭을 연습합니다.", "제공받은 자료로 IR 덱을 제작하고 적합한 투자사 후보와 제안 계획을 정리합니다."] },
] as const satisfies readonly {
  name:string; topic:typeof PROJECT_TOPICS[number]; color:string; icon:string; tasks:readonly [string,string,string];
}[];

export const inquiry = "/mentoring/inquiry";

// 설계 값은 신청서 필드에 연결하고 사용자가 쓴 본문과 별도 관심 분야를 보존한다.
export function applyPlan(draft:Map<string,string[]>, mode:number, selected:number[]) {
  const other=(draft.get("topics")??[]).filter(topic=>!packages.some(p=>p.topic===topic));
  draft.set("mode",[modes[mode].name]);
  draft.set("topics",[...selected.map(i=>packages[i].topic), ...other]);
}
