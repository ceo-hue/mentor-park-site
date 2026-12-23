// The site's services. The menu has four (`services`); the investor finder and
// the lead mentor's project inquiry sit one level below (`parents`).
export const worlds = {
  support: { name: "지원사업", label: "SUPPORT BRAIN", tone: "#9eeaff", href: "/support", action: "검색으로 돌아가기",
    description: "정부지원사업 · 투자사" },
  mentor: { name: "멘토링", label: "SYNAPSE", tone: "#6fffe1", href: "/onair#crew", action: "3D 멘토 연결망 들어가기",
    description: "사업계획서부터 투자 발표까지" },
  event: { name: "프로그램", label: "GALAXY", tone: "#ffd7a2", href: "/onair?tab=event", action: "3D 프로그램 은하 들어가기",
    description: "행사 · 교육 · 멘토링" },
  pmf: { name: "PMF 참여", label: "RESONANCE", tone: "#e1b4ff", href: "/onair?tab=pmf", action: "3D 공명 진단 시작하기",
    description: "자가 진단 · 아이디어 쇼룸" },
  investor: { name: "투자자 찾기", label: "INVESTOR DNA", tone: "#b8a8ff", href: "/support/investors", action: "투자자 DNA 들어가기",
    description: "액셀러레이터 · TIPS 운영사 · 벤처캐피탈" },
  project: { name: "사업개발 프로젝트", label: "CORE", tone: "#9abaff", href: "/mentoring/inquiry", action: "3D로 프로젝트 설계하기",
    description: "분야별 전문가 · 협업 방식" },
} as const;
export type World = keyof typeof worlds;
export const ids = Object.keys(worlds) as World[];
/** the four menu items, in menu order */
export const services = ["support", "mentor", "event", "pmf"] as const satisfies readonly World[];
export type Service = (typeof services)[number];
/** level-2 worlds and the service they belong to */
export const parents: Partial<Record<World, Service>> = { investor: "support", project: "mentor" };
/** the worlds drawn on the universe map: the four services and the investor DNA */
export const mapIds: World[] = ["support", "mentor", "event", "pmf", "investor"];
/** the 3D view of each world (support and investors draw their 3D on the page itself) */
export const spaceOf = (id: World) => (id === "support" || id === "investor" ? worlds[id].href : `/universe/${id}`);
/** 맨 위 메뉴의 도착지: 지원사업 · 멘토링은 3D 공간, 행사는 광장, PMF 참여는 자가 진단과 쇼룸이 함께 있는 첫 화면 */
export const navHref = (id: World) => (id === "pmf" || id === "event" ? worlds[id].href : spaceOf(id));
export type Suggestion = { id: World; reason: string };

export function suggestService(subject: string): Suggestion | undefined {
  const text = subject.replace(/\s/g, "");
  if (/투자|피칭|데모데이|IR\b/i.test(text)) return {
    id: "investor", reason: "투자 단계와 분야별 투자사",
  };
  if (/강의|교육|행사|워크숍|네트워킹|사업계획서/.test(text)) return {
    id: "event", reason: "창업 강의와 행사 기록",
  };
  if (/MVP|개발대행|제작의뢰|협업|프로젝트/i.test(text)) return {
    id: "project", reason: "분야별 전문가 추천",
  };
  if (/시제품|판로|마케팅|기술|아이디어|고객|시장|사업화|제품화|검증|목업|PMF/i.test(text)) return {
    id: "pmf", reason: "고객이 제품을 선택하는 이유 진단",
  };
  if (/멘토|컨설팅|상담/.test(text)) return { id: "mentor", reason: worlds.mentor.description };
}
