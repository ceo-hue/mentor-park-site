import type { Program } from "@/app/support/catalog";

/**
 * 공고의 지원 내용에서 실제로 받는 것만 뽑는다.
 * terms 는 금액, items 는 받는 것의 이름. 공고에 적힌 말과 숫자만 쓰고, 자부담·총예산·조건은 넣지 않는다.
 */
const AMT = String.raw`\d[\d,.]*\s*(?:천만|백만|만|억)\s*(?:\d+\s*천만\s*)?(?:원|불|달러)`;
const amount = new RegExp(AMT);
const phrase = new RegExp(String.raw`(?:\S{1,4}\s?통과\s?시\s)?(?:(?:청년 )?(?:기업|업체|팀|과제|1인|1명|1개사)당\s)?(?:기업지원금\s|초기 투자\s)?(?:(?:연간|매월|월|최대|미화)\s?)*${AMT}(?:\s*~\s*(?:최대\s*)?${AMT})?(?:,\s*[^,]{0,10}?${AMT})?(?:\s?이내)?(?:\s?(?:직접투자 검토|직접투자|투자|지원|지급))?`);

const space = "입주 공간";
const words: [RegExp, string][] = [
  [/(?:임대료|임차료)[^.]{0,14}(?:무상|무료)|무상[^.]{0,8}임대/, "임대료 무료"],
  [/별도\s?기준[^.]{0,12}임대료 감면|(?:재학생|졸업생)[^.\n]{0,20}감면/, "일부 임대료 감면"],
  [/임대료[^.]{0,8}(?:할인|감면)|(?:저렴한|할인된)[^.]{0,8}(?:임대료|관리비|금액)/, "임대료 할인"],
  [/임[대차]료[^.]{0,6}지원/, "임대료 지원"],
  [/촬영\s?공간/, "촬영 공간"],
  [/사무\s?공간|사무실|오피스/, "사무공간"], [/(?:입주|창업|보육|업무)\s?공간|보육실/, space],
  [/임대보증금 무이자/, "임대보증금 무이자"],
  [/사업화\s?(?:자금|비용)|사업비\s?지원/, "사업화 자금"], [/정책자금/, "정책자금"],
  [/인턴십 운영지원금/, "인턴십 지원금"],
  [/기술료 지원/, "기술이전 비용"],
  [/직접 ?투자|투자 (?:가능성 )?검토|투자사? ?연계|투자:/, "투자 연계"],
  [/데모데이|Demoday|IR ?(?:피칭|발표|기회)|피칭/i, "IR·데모데이"], [/투자(?:유치)? 상담|투자밋업/, "투자 상담"],
  [/시제품/, "시제품 제작"], [/특허\s?(?:출원|등록|\d건)|\(특허|지식재산권|지재권|지적재산권/, "특허 지원"],
  [/전시(?:비|회)|박람회/, "전시회 참가"], [/여비|왕복 항공/, "항공·숙박비"],
  [/언론\s?홍보|보도자료/, "언론 홍보"], [/온라인 전시장/, "온라인 전시장"], [/마케팅/, "마케팅"], [/판로/, "판로 연결"],
  [/PoC|오픈이노베이션|협업 매칭/i, "대기업 협업"], [/크레딧/, "AI 크레딧"],
  [/진단 ?리포트/, "진단 리포트"], [/인증 ?기준.{0,3}제정/, "인증 기준 제정"],
  [/고성능 컴퓨터/, "고성능 컴퓨터"], [/3D ?프린/, "3D프린팅"],
  [/채용 매칭|인재추천/, "채용 매칭"], [/공동개발|기술 협업/, "공동개발 매칭"],
  [/국적 부여/, "국적 부여 추천"], [/Special Visa/, "비자 추천서"],
  [/벤처(?:확인 ?)?인증|벤처확인/, "벤처인증 준비"], [/통역[^.]{0,8}이용권/, "통역 이용권"],
  [/멘토링|멘터링|멘토-멘티|Mentoring/i, "멘토링"], [/컨설팅|1:1 코칭|경영자문/, "컨설팅"],
  [/교육(?!장|부|기관|생)|특강|캠프|아카데미/, "교육"], [/전문가 상담|애로\s?해소/, "전문가 상담"], [/네트워킹|네트워크|교류/, "네트워킹"],
];
/** 받는 것이 아니라 조건, 비용, 안내를 적은 줄 */
const not = /지원되지|미지원|제외|부담|불가|자격|제한요건|대상\s*:|신청\s?(?:방법|기간|대상|절차)|이용(?:시간|장소)|추가안내|계약|개요$|분야\s*:/;
const notMoney = /관리비|급여|총\s?\d|총액|재원|미만|초과|매출|상당/;
/** 괄호 밖에 적힌 조건: "기술료 1,000만원 이상"은 받는 돈이 아니다 */
const condition = new RegExp(AMT + String.raw`\s?이상`);
const plain = (s: string) => s.replace(/\([^)]*\)/g, "").replace(/^[^:]{1,20}:\s*/, "").trim();
/** 분야마다 먼저 보여 줄 것 */
const first: [RegExp, RegExp][] = [
  [/시설|공간/, /공간|임대료/], [/멘토링|교육/, /멘토링|컨설팅|교육/], [/행사/, /네트워킹|IR|투자/], [/판로/, /판로|홍보|전시|협업/],
];

const tidy = (s: string) => s.replace(/(\d)\s*(천만|백만|만|억)\s*원/g, "$1$2 원").replace(/(\d+)백만 원/g, (_, n) => (Number(n) * 100).toLocaleString("ko-KR") + "만 원")
  .replace(/억 원 ~ (?:최대 )?/, "억~").replace(/\s+/g, " ").trim();

export function gainOf(p: Pick<Program, "name" | "benefit" | "official">) {
  const source = (p.benefit || "").replace(new RegExp(`(최대\\s*${AMT})(?:까지)?\\s*/\\s*명`), "1명당 $1");
  const lines = source.replace(/[※＊*]/g, "\n!").replace(/\s\/\s|\s[-–·]\.?\s?|[❍◦○□■•⦁▪✓①-⑮\uf000-\uf0ff[\]]|(?:^|\s)\(?\d[.)]\s/g, "\n").split("\n").map(s => s.trim())
    .filter(s => s && !s.startsWith("!") && !not.test(s));

  const terms: string[] = [];
  let named = false;
  // 한 곳이 받는 한도를 적은 줄이 먼저다: "과제당 최대 40백만 원"
  const capped = (s: string) => Number(!/당\s?(?:월|최대)|한도/.test(s));
  for (const line of [...lines].sort((a, b) => capped(a) - capped(b))) {
    if (!amount.test(line) || notMoney.test(line) || condition.test(line.replace(/\([^)]*\)/g, ""))) continue;
    const [, label = "", rest = line] = line.match(/^([^:]{1,20}?)\s*:\s*(.+)$/) ?? [];
    const bare = rest.replace(/\([^)]*\)/g, "").trim();
    const found = amount.test(bare) && bare.length <= 26 && !label ? bare : rest.match(phrase)?.[0] ?? "";
    if (!found) continue;
    // "월 120만원 X 4개월 X 매칭 실습생 수"처럼 곱셈으로 적은 것
    const each = rest.match(new RegExp(`(월\\s?${AMT})\\s*[X×]\\s*(\\d+개월)\\s*[X×]\\s*(?:매칭 )?(\\S+) 수`));
    if (each) { terms.push(tidy(`${each[3]} 1명당 ${each[1]}, ${each[2]}`)); continue; }
    const who = /투자\s?유치까지/.test(line) ? "투자유치 시 " : label && label.length <= 8 && !/[(]|지원|금액|규모|한도|혜택/.test(label) ? label + " " : "";
    // 둘째 금액은 둘 다 무엇의 금액인지 이름이 있을 때만 적는다.
    if (terms.length && !(who && named)) continue;
    named = !!who;
    terms.push(tidy(who + found));
  }

  const text = lines.join("\n"), name = p.name.replace(/\([^)]*\)/g, " ").replace("교육생", "교육");
  const at = (s: string) => words.map(([word, item]) => ({ item, i: s.search(word) })).filter(x => x.i >= 0).sort((a, b) => a.i - b.i).map(x => x.item);
  let items = at(text);
  const official = p.official ?? "";
  if (/시설|공간/.test(official)) {
    if (/임대공급|입점|수의계약/.test(name)) items = [/상가/.test(name) ? "상가 임대" : "업무시설 임대", ...items.filter(i => !i.endsWith("공간"))];
    else if (/입주|보육생/.test(name) && !items.some(i => i.endsWith("공간"))) items.unshift(space);
  }
  if (!items.length) items = at(name);
  // 임대료는 가장 좋은 조건 하나만 말한다.
  const rent = items.filter(i => i.startsWith("임대료"));
  const best = ["임대료 무료", "임대료 할인", "임대료 지원"].find(i => rent.includes(i));
  // 어떤 기업은 무료, 어떤 기업은 할인이면 둘 다 적는다.
  const both = rent.includes("임대료 무료") && rent.includes("임대료 할인");
  items = [...new Set(items)].filter(i => !i.startsWith("임대료") || i === best).map(i => both && i === best ? "임대료 무료·할인" : i);
  if (items.includes("일부 임대료 감면")) items = items.filter(i => i !== "임대료 할인");
  if (items.includes("사무공간")) items = items.filter(i => i !== space);
  const lead = first.find(([field]) => field.test(official))?.[1];
  if (lead) items = [...items.filter(i => lead.test(i)), ...items.filter(i => !lead.test(i))];
  if (items.includes("교육") && /(?:전액|교육|특강|참가비)[^.]{0,8}무료|무료\s?(?:교육|특강)/.test(source + " " + p.name)) items = items.map(i => i === "교육" ? "무료 교육" : i);
  // 하나뿐이면 무엇의 컨설팅인지까지 적는다: "공정 혁신을 위한 단기 컨설팅"
  if (items.length === 1 && !terms.length && /^(?:컨설팅|교육|멘토링)$/.test(items[0])) {
    const line = lines.map(plain).find(s => s.includes(items[0]) && s.length > items[0].length + 3 && s.length <= 28);
    if (line) items = [line.replace(/\s*(?:지원|제공)$/, "")];
  }
  return items.length || terms.length ? { items: items.slice(0, 4), terms: [...new Set(terms)].slice(0, 2) } : undefined;
}

/** 카드의 한 줄. 금액을 먼저, 이어서 받는 것을 자리에 맞게. 카드에 이미 적힌 종류는 되풀이하지 않는다 */
export function gainLine({ items, terms }: { items: string[]; terms: string[] }, label = "", max = 30) {
  const all = [...terms, ...items], rest = all.filter(s => s !== label);
  let line = "";
  for (const s of rest.length ? rest : all) {
    const next = line ? line + " · " + s : s;
    if (line && next.length > max) break;
    line = next;
  }
  return line;
}
