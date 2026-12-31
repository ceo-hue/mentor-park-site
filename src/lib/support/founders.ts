/**
 * 누가 신청할 수 있는지를 창업 기간으로 나눈다: 예비 · 초기(3년 이내) · 도약(3년 초과).
 * 공고 글에 적힌 조건이 먼저이고, 글에 없을 때 K-Startup의 "창업 기간" 칸을 따른다.
 */
const squeeze = (s: string) => s.normalize("NFKC").replace(/[\s·ㆍ()-]/g, "").toLowerCase();

/** 신청할 수 없는 곳을 적은 부분은 대상으로 읽지 않는다 */
export const withoutExcluded = (target: string) => target.replace(/(?:^|\s\/\s)제외 대상: [\s\S]*$/, "");

/** 아직 사업자가 아닌 사람 */
const BEFORE = /예비(?!사회적|마을|노동|군|심사|평가)|창업(?:예정|준비|희망)|창업에관심|prospective|사업자등록이?되어있지않은/;
/** 이미 사업을 하는 곳만 받는다는 말. "개인 또는 법인"은 둘 다 받는다 */
const COMPANY = /기업|사업자|사업주|(?<!개인(?:또는|및|,))법인|소상공인|소공인/;
const BUSINESS = /창업|기업|사업|스타트업|startup|소상공인|소공인|법인/;
const OVER3 = /3년(?:을)?(?:초과|이상)|3년?[~∼]7년/;

/** "창업 후 7년 미만", "업력 7년 이내"의 햇수 */
function limits(s: string) {
  const before = [...s.matchAll(/(?:창업|업력|개시|설립)[^0-9|,.]{0,12}(\d{1,2})년(?:이내|미만|이하|차이하|이경과|이지나지)/g)];
  const after = [...s.matchAll(/(\d{1,2})년(?:이내|미만|이하)[^0-9|,.]{0,6}(?:창업|스타트업)/g)];
  return [...before, ...after].map(m => Number(m[1]));
}

/** 글만으로 읽은 창업 기간. 적혀 있지 않으면 비운다 */
export function yearsIn(words: string) {
  const s = squeeze(words), years = limits(s), over = OVER3.test(s);
  return [
    (/초기창업|창업초기/.test(s) || years.some(y => y <= 3) || (years.length > 0 && !over)) && "초기",
    (/도약기|창업도약/.test(s) || over || years.some(y => y > 3)) && "도약",
  ].filter(Boolean) as string[];
}

/** K-Startup의 창업 기간 칸을 공고 글로 바로잡는다 */
export function foundersOf(official: string[], target: string) {
  const s = squeeze(withoutExcluded(target)), found = new Set(official);
  if (!s) return official;
  if (!BUSINESS.test(s)) return [];
  if (BEFORE.test(s)) found.add("예비");
  // 모든 칸을 고른 공고가 많다. 글이 기업만 받는다면 예비창업자에게 보이지 않는다.
  else if (COMPANY.test(s)) found.delete("예비");
  // "7년미만" 하나만 고른 공고는 창업 첫해부터 받는다. 3년 초과라고 적은 공고는 그대로 둔다.
  if (found.has("도약") && !OVER3.test(s)) found.add("초기");
  return ["예비", "초기", "도약", "재도전"].filter(x => found.has(x));
}
