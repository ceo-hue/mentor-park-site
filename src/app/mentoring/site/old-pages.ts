/** 공개를 닫은 페이지. 이름과 예전 주소 (화면은 (space)/mentoring/site/old, 예전 주소는 next.config.ts가 광장으로 보낸다) */
export const oldPages = {
  home: { name: "기존 홈", was: "/about" },
  classic: { name: "예전 개인 사이트", was: "/classic" },
  universe: { name: "우주 지도", was: "/universe" },
  mentor: { name: "3D 멘토 연결망", was: "/universe/mentor" },
  event: { name: "3D 프로그램 은하", was: "/universe/event" },
  pmf: { name: "PMF 자가 진단", was: "/universe/pmf" },
  idea: { name: "PMF 아이디어 올리기", was: "/pmf/new" },
} as const;
export type OldPage = keyof typeof oldPages;
export const oldHref = (id: OldPage) => `/mentoring/site/old/${id}`;

/** 아직 공개하지 않은 시안 */
export const drafts = [
  ["새 디자인", "/mentoring/site/design"],
  ["새 광장", "/mentoring/site/dive"],
  ["광장 플랫폼", "/mentoring/site/dive/plan/platform.html"],
] as const;
