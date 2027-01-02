/** 투자사 찾기 화면을 조건이 걸린 채로 연다. count 는 투자사 자료와 같아야 한다 (backers.test.ts) */
export type Backers = { label: string; count: number; query: string; /** 소재지 자료가 있어 지역을 이어받는다 */ regional: boolean };
export const accelerators: Backers = { label: "액셀러레이터", count: 547, query: "kind=ac", regional: true };
export const tips: Backers = { label: "TIPS 운영사", count: 125, query: "kind=tips", regional: true };
export const lips: Backers = { label: "LIPS 운영사", count: 60, query: "lips=1", regional: true };
export const ventures: Backers = { label: "벤처캐피탈", count: 544, query: "kind=vc", regional: false };

/** 사업자 등록 뒤 지난 시간(plan.ts 의 ages)에 맞춰 먼저 만날 투자사 */
export const backersOf = (age: number) => age > 2 ? ventures : age === 2 ? tips : accelerators;
/** 운영사가 먼저 투자해야 신청할 수 있는 사업이면 그 운영사 */
export function operatorsOf(program: string) {
  if (/LIPS|민간투자연계형 매칭융자/.test(program)) return lips;
  return /팁스\(TIPS\)|TIPS연계형/.test(program) ? tips : undefined;
}
export const backersHref = (b: Backers, region: string) =>
  `/?tab=support&group=investors&${b.query}${b.regional && region ? `&region=${encodeURIComponent(region)}` : ""}`;
