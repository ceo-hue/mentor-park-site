/** 공고를 받아 오는 기관. 지원사업의 구역은 이 차례로 놓는다. name은 구역의 제목, title은 온전한 이름, by는 맡은 기관 */
export const origins = [
  { id: "kstartup", name: "K-스타트업", title: "K-스타트업", by: "창업진흥원", url: "https://www.k-startup.go.kr/", of: /^K-Startup/ },
  { id: "mss", name: "중기부", title: "중소벤처기업부", by: "", url: "https://www.mss.go.kr/", of: /통합공고|중기부 공고/ },
  { id: "sbiz24", name: "소상공인24", title: "소상공인24", by: "소상공인시장진흥공단", url: "https://www.sbiz24.kr/", of: /^소상공인24/ },
  { id: "fanfan", name: "판판대로", title: "판판대로", by: "한국중소벤처기업유통원", url: "https://fanfandaero.kr/", of: /^판판대로/ },
  { id: "kocca", name: "콘텐츠진흥원", title: "한국콘텐츠진흥원", by: "", url: "https://www.kocca.kr/", of: /^한국콘텐츠진흥원/ },
  { id: "msit", name: "과기정통부", title: "과학기술정보통신부", by: "", url: "https://www.msit.go.kr/", of: /^과학기술정보통신부/ },
] as const;
/** 목록의 차례. 맨 뒤는 나머지를 모은 것 */
export const originGroups: readonly { id: Origin; name: string; by: string }[] = [...origins, { id: "other", name: "그 외", by: "" }];
export type Origin = (typeof origins)[number]["id"] | "other";

export const originOf = (source: string): Origin => origins.find(o => o.of.test(source))?.id ?? "other";
export const originInfo = (id: Origin) => origins.find(o => o.id === id);
