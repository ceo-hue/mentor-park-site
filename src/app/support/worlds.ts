export const worlds = {
  support: { name: "지원사업", label: "SUPPORT BRAIN", tone: "#9eeaff", href: "/support", action: "검색으로 돌아가기",
    description: "선택한 조건에 맞는 정부지원사업과 관심사업을 확인하세요." },
  mentor: { name: "멘토링", label: "SYNAPSE", tone: "#6fffe1", href: "/mentoring/mentors", action: "3D 멘토 연결망 들어가기",
    description: "사업계획서부터 투자 발표까지, 지금 막힌 부분을 멘토와 상의하세요." },
  pmf: { name: "PMF 매거진", label: "RESONANCE", tone: "#e1b4ff", href: "/guides/pmf", action: "3D 공명 진단 시작하기",
    description: "고객은 어떤 순간에 제품을 선택할까요? 매거진에서 사례를 살펴보세요." },
  event: { name: "행사·교육", label: "GALAXY", tone: "#ffd7a2", href: "/support/events", action: "3D 행사 은하 들어가기",
    description: "온에어플래닛이 참여한 창업 행사와 사업계획서 작성 강의를 만나보세요." },
  project: { name: "프로젝트", label: "CORE", tone: "#9abaff", href: "/mentoring/inquiry", action: "3D로 프로젝트 설계하기",
    description: "PMF 검증, MVP 제작, IR 자료 준비에 필요한 협업을 제안해 주세요." },
} as const;
export type World = keyof typeof worlds;
/** the 3D space of each world (the flat page stays at `href`) */
export const spaceOf = (id: World) => (id === "support" ? worlds.support.href : `/universe/${id}`);
export const ids = Object.keys(worlds) as World[];
export type Suggestion = { id: World; reason: string };

export function suggestService(subject: string): Suggestion | undefined {
  const text = subject.replace(/\s/g, "");
  if (/투자|피칭|데모데이|IR\b/i.test(text)) return {
    id: "mentor", reason: "투자 유치를 준비한다면 멘토와 함께 IR 자료에서 시장성과 성장 가능성을 어떻게 설명할지 점검해 보세요.",
  };
  if (/강의|교육|행사|워크숍|네트워킹|사업계획서/.test(text)) return {
    id: "event", reason: "사업계획서를 준비할 때 참고할 강의와 창업자들이 참여한 행사 기록을 살펴보세요.",
  };
  if (/MVP|개발대행|제작의뢰|협업|프로젝트/i.test(text)) return {
    id: "project", reason: "첫 제품을 함께 만들 팀이 필요하다면 구현할 기능과 개발 범위를 상의해 보세요.",
  };
  if (/시제품|판로|마케팅|기술|아이디어|고객|시장|사업화|제품화|검증|목업|PMF/i.test(text)) return {
    id: "pmf", reason: "첫 제품에 어떤 기능을 담을지 고민된다면 고객이 지금 쓰는 방법을 바꿀 이유부터 살펴보세요.",
  };
  if (/멘토|컨설팅|상담/.test(text)) return { id: "mentor", reason: worlds.mentor.description };
}
