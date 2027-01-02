/** 공개를 닫은 페이지. 이름과 예전 주소 (화면은 (space)/mentoring/site/old, 예전 주소는 next.config.ts가 광장으로 보낸다) */
export const oldPages = {
  home: { name: "기존 홈", was: "/about" },
  classic: { name: "예전 개인 사이트", was: "/classic" },
  universe: { name: "우주 지도", was: "/universe" },
  mentor: { name: "3D 멘토 연결망", was: "/universe/mentor" },
  event: { name: "3D 프로그램 은하", was: "/universe/event" },
  pmf: { name: "PMF 자가 진단", was: "/universe/pmf" },
  support: { name: "지원사업 찾기 (SUPPORT BRAIN)", was: "/support" },
  investors: { name: "투자자 찾기 (INVESTOR DNA)", was: "/support/investors" },
  project: { name: "3D로 프로젝트 설계하기", was: "/universe/project" },
  idea: { name: "PMF 아이디어 올리기", was: "/pmf/new" },
  semas: { name: "소상공인24 전체 공고", was: "/support/semas" },
  fanfandaero: { name: "판판대로 전체 공고", was: "/support/fanfandaero" },
  kocca: { name: "한국콘텐츠진흥원 전체 공고", was: "/support/kocca" },
  msit: { name: "과기정통부 전체 공고", was: "/support/msit" },
} as const;
export type OldPage = keyof typeof oldPages;
export const oldHref = (id: OldPage) => `/mentoring/site/old/${id}`;

/** 자료를 받아 오는 곳마다의 지난 공고까지 모두. 지금 신청할 수 있는 것은 지원사업 목록에 함께 나온다 */
export const archives: OldPage[] = ["semas", "fanfandaero", "kocca", "msit"];

/** 아직 공개하지 않은 시안 */
export const drafts = [
  ["행성 디자인", "/mentoring/site/planet"],
  ["새 디자인", "/mentoring/site/design"],
  ["새 광장", "/mentoring/site/dive"],
  ["광장 플랫폼", "/mentoring/site/dive/plan/platform.html"],
] as const;
