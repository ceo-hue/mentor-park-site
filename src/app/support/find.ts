import { filterCatalog, foldSeries, regionsOf, topics, type Entry, type initial } from "./catalog";
import { audience, cells, fills, gate, labels, when, type Cell, type Fit, type Fits } from "./plan";
import { orgKey, proof, type Graph, type Org, type OrgType } from "./relations";

/**
 * 검색: 적은 말의 뜻(지역 · 사업자 등록 · 필요한 것 · 대상 · 업종 · 기관)을 읽고, 관련 있는 순서로 놓는다.
 * 기관은 글자가 아니라 관계로 찾는다: "한양대"는 한양대학교가 운영하거나 주관하는 사업이다 (relations.ts).
 * 글자가 우연히 겹친 공고는 넣지 않는다 ("용인"과 "고용인력", "IP"와 "TIPS").
 */
type Sense = { re: RegExp; label: string; cells?: Cell[]; who?: string; field?: string[]; type?: Fit["type"] };
const senses: Sense[] = [
  { re: /시제품|시작품|프로토타입|mvp|목업|제품 ?제작/, label: cells.proto.label, cells: ["proto"] },
  { re: /마케팅|홍보|광고|브랜딩/, label: cells.promo.label, cells: ["promo"] },
  { re: /판로 ?개척|판로|유통|입점/, label: cells.sales.label, cells: ["sales"] },
  { re: /투자 ?유치|투자금|투자사|투자|ir/, label: cells.invest.label, cells: ["invest"] },
  { re: /지식 ?재산권?|지재권|특허 ?출원|특허|ip/, label: cells.ip.label, cells: ["ip"] },
  { re: /r&d|rnd|알앤디|연구 ?개발비?|기술 ?개발/, label: cells.rnd.label, cells: ["rnd"] },
  { re: /poc|피오씨|기술 ?검증|기술 ?실증|실증/, label: cells.poc.label, cells: ["poc"] },
  { re: /시장 ?(?:검증|반응|테스트)/, label: cells.market.label, cells: ["market"] },
  { re: /(?:비즈니스|사업|수익) ?모델|bm/, label: cells.model.label, cells: ["model"] },
  { re: /인건비|채용|직원|팀 ?빌딩|팀원/, label: cells.team.label, cells: ["team"] },
  { re: /사무실|사무 ?공간|입주 ?공간|창업 ?공간|작업실|공유 ?오피스|오피스|코워킹|입주|창업 ?보육 ?센터|보육 ?센터|임대료|임차료|월세|공간/, label: cells.space.label, cells: ["space"] },
  { re: /융자|대출|보증|정책 ?자금|이차 ?보전/, label: cells.loan.label, cells: ["loan"] },
  { re: /사업화 ?자금|사업화 ?지원금?|창업 ?자금|창업 ?지원금|창업 ?패키지|패키지|보조금|지원금|자금|사업비|돈/, label: cells.fund.label, cells: ["fund"] },
  { re: /창업 ?교육|교육|멘토링|멘토|컨설팅|상담|강의|아카데미/, label: cells.learn.label, cells: ["learn"] },
  { re: /경진 ?대회|경연 ?대회|공모전|대회|해커톤/, label: cells.contest.label, cells: ["contest"] },
  { re: /재창업자?|재도전|폐업/, label: labels.who.restart, who: "restart" },
  { re: /청년/, label: labels.who.youth, who: "youth" },
  { re: /중장년|시니어|[45]0대/, label: labels.who.middle, who: "middle" },
  { re: /여성|여자/, label: labels.who.women, who: "women" },
  { re: /대학생|대학원생|학생/, label: labels.who.student, who: "student" },
  { re: /외국인|유학생/, label: labels.who.foreigner, who: "foreigner" },
  { re: /장애인/, label: labels.who.disabled, who: "disabled" },
  { re: /제대 ?군인|군인/, label: labels.who.veteran, who: "veteran" },
  { re: /소상공인|자영업자?|가게|점포/, label: labels.type.small, type: "small" },
  { re: /사회적 ?기업|소셜 ?벤처|사회적 ?경제/, label: labels.type.social, field: ["social"], type: "social" },
  { re: /앱 ?개발|어플|앱|웹 ?서비스|플랫폼|소프트웨어|saas|it|ict/, label: labels.field.ict, field: ["ict"] },
  { re: /제조업?|하드웨어/, label: labels.field.make, field: ["make"] },
  { re: /바이오|의료 ?기기|의료|헬스 ?케어/, label: labels.field.bio, field: ["bio"] },
  { re: /친환경|환경|기후 ?테크|에너지/, label: labels.field.green, field: ["green"] },
  { re: /푸드 ?테크|식품|푸드|농업|농식품/, label: labels.field.food, field: ["food"] },
  { re: /카페|음식점|식당|외식업?|로컬/, label: labels.field.local, field: ["local", "food"] },
  { re: /관광|여행/, label: labels.field.tour, field: ["tour"] },
  { re: /패션|뷰티|화장품/, label: labels.field.fashion, field: ["fashion"] },
  { re: /콘텐츠|게임|웹툰|영상|공예/, label: labels.field.culture, field: ["culture"] },
  { re: /스포츠/, label: labels.field.sport, field: ["sport"] },
  { re: /해양|수산업?/, label: labels.field.sea, field: ["sea"] },
  { re: /핀테크|금융/, label: labels.field.fin, field: ["fin"] },
];
const whole = (re: RegExp) => new RegExp(`^(?:${re.source})$`, "i"), lead = (re: RegExp) => new RegExp(`^(?:${re.source})`, "i");
const exactly = senses.map(s => whole(s.re)), starts = senses.map(s => lead(s.re));
/** 띄어 쓴 한 낱말("사업화 자금")을 붙인다. 긴 낱말부터 */
const joined = senses.flatMap(s => s.re.source.split("|").filter(x => x.includes(" ?") && !/[()]/.test(x))).concat("시장 ?검증", "시장 ?반응", "비즈니스 ?모델", "사업 ?모델", "수익 ?모델",
  "사업자 ?등록 ?전", "창업 ?중심 ?대학", "크라우드 ?펀딩", "오픈 ?이노베이션", "1인 ?창조 ?기업", "캠퍼스 ?타운", "메이커 ?스페이스").sort((a, b) => b.length - a.length)
  .map(source => new RegExp(`(?<![가-힣A-Za-z0-9])${source}`, "gi"));

/** 사업자 등록과 업력을 말하는 낱말 → 업력 구간(plan.ts 의 ages) */
const stages: { re: RegExp; label: string; ages: number[] }[] = [
  { re: /^(예비|예비창업|예비창업자|예비단계|사업자등록전|등록전|창업전)$/, label: "사업자 등록 전", ages: [0] },
  { re: /^(초기|초기창업|초기창업자|초기창업기업|초기단계)$/, label: "등록 후 3년 이내", ages: [1, 2] },
  { re: /^(도약|도약기|성장기)$/, label: "등록 후 3 ~ 7년", ages: [3] },
];
/** 무엇을 찾는지 말해 주지 않는 낱말 */
const idle = /^(정부|정부지원|정부지원사업|지원|지원사업|사업|사업들|창업|창업자|창업자들|창업지원|창업지원사업|스타트업|기업|회사|프로그램|공고|모집|신청|추천|찾기|검색|필요|필요한|필요해|필요해요|받을|받는|받고|받기|수|있는|있나|있나요|좋은|하는|하고|싶어|싶어요|싶은|위한|관련|비|비용|제작비|대상|전용|분야|업종|단계|방법|어디|뭐|무료|운영|운영사|운영기관|운영하는|주관|주관사|주관기관|주관하는|수행기관|맡은|산학협력단|창업지원단|올해|2026|2027|2026년|2027년)$/;
/** 기관의 유형을 말하는 낱말 → 그런 곳이 운영하는 사업 */
const kinds: { re: RegExp; type: OrgType }[] = [
  { re: /^(대학|대학교|대학들)$/, type: "대학" },
  { re: /^(창조경제혁신센터|혁신센터|창경센터|창경)$/, type: "창조경제혁신센터" },
  { re: /^(테크노파크|tp)$/, type: "테크노파크" },
  { re: /^(진흥원|공공기관)$/, type: "진흥원·공공기관" },
  { re: /^(지자체|시청|군청|구청|도청)$/, type: "정부·지자체" },
  { re: /^(협회|협회들)$/, type: "협회·단체" },
];
const same: Record<string, string[]> = { 예창패: ["예비창업패키지"], 초창패: ["초기창업패키지"], 창도패: ["창업도약패키지"], 도약패키지: ["창업도약패키지"], 창중대: ["창업중심대학"], 청창사: ["청년창업사관학교"],
  모창: ["모두의 창업"], 재도패: ["재도전성공패키지"], 스마트팩토리: ["스마트공장"], 프리팁스: ["프리팁스", "pre-tips"], dips: ["dips", "초격차"], 디딥스: ["dips", "초격차"],  팁스: ["팁스", "tips"], tips: ["팁스", "tips"], 립스: ["립스", "lips", "민간투자연계형"], lips: ["립스", "lips", "민간투자연계형"],
  딥테크: ["딥테크", "deeptech"], ai: ["ai", "인공지능"], 인공지능: ["ai", "인공지능"], 수출: ["수출", "해외 진출", "해외진출"], 해외진출: ["해외진출", "해외 진출", "글로벌"], 해외: ["해외", "글로벌"], 글로벌: ["글로벌", "해외"] };

const sidos: Record<string, string> = { 서울특별시: "서울", 부산광역시: "부산", 대구광역시: "대구", 인천광역시: "인천", 광주광역시: "광주", 대전광역시: "대전", 울산광역시: "울산", 세종특별자치시: "세종",
  경기도: "경기", 강원도: "강원", 강원특별자치도: "강원", 충청북도: "충북", 충청남도: "충남", 전라북도: "전북", 전북특별자치도: "전북", 전라남도: "전남", 경상북도: "경북", 경상남도: "경남", 제주도: "제주", 제주특별자치도: "제주" };

const flat = (s: string) => s.toLowerCase().replace(/[\s·ㆍ‧\-_()[\]'"“”‘’]/g, "");
/** 영문 약어는 낱말로 있을 때만, 한글은 띄어쓰기와 상관없이 */
function has(text: string, squeezed: string, word: string) {
  if (/^[a-z0-9&]+$/.test(word)) return new RegExp(`(?<![a-z0-9])${word.replace(/[&]/g, "\\&")}(?![a-z0-9&])`).test(text);
  return squeezed.includes(flat(word));
}

type Text = { name: string; nameFlat: string; gives: string; givesFlat: string; org: string; orgFlat: string; rest: string; restFlat: string };
const texts = new WeakMap<object, Text>();
function textOf(p: Entry, fit?: Fit): Text {
  const key = p.also ?? fit ?? p, kept = texts.get(key);
  if (kept) return kept;
  const [gives, ...about] = p.benefit.split(/\|\s*개요:/);
  const low = [[p.name, ...p.also ?? []].join(" | "), `${fit?.get ?? ""} ${gives}`, `${p.agency} ${p.host}`, `${p.target} ${about.join(" ")} ${fit?.only ?? ""}`].map(s => s.toLowerCase());
  const [a, b, c, d] = low.map(flat);
  const text = { name: low[0], nameFlat: a, gives: low[1], givesFlat: b, org: low[2], orgFlat: c, rest: low[3], restFlat: d };
  texts.set(key, text);
  return text;
}

export type Term = { text: string; words: string[]; sense?: Sense; /** 이 말이 가리키는 기관 */ orgs?: Org[]; /** 이런 곳이 운영하는 사업 */ kind?: OrgType };
export type Asked = { region: string; district: string; ages: number[]; terms: Term[]; /** 이렇게 알아들었다는 표시 */ read: string[]; /** 지역 이름을 뺀 나머지 */ rest: string; /** 줄임말로 적은 기관의 온 이름까지 푼 나머지 (기관 줄에서 찾을 때) */ plain: string };

const senseOf = (word: string) => senses[exactly.findIndex(re => re.test(word))];
const term = (word: string, sense = senseOf(word)): Term => ({ text: word, words: same[word] ?? [word], sense });

/** 적은 말을 읽는다. names 는 공고 이름에 있는 말인지 본다 */
export function understand(query: string, entries: Entry[], graph?: Graph): Asked {
  const asked: Asked = { region: "", district: "", ages: [], terms: [], read: [], rest: "", plain: "" };
  const spots = new Set<string>();
  let text = query.trim().toLowerCase().replace(/[,./?!#"'“”‘’]+/g, " ");
  for (const re of joined) text = text.replace(re, m => m.replace(/\s/g, ""));
  // "성북구청" "용인시청"은 그 지역이다
  text = text.replace(/([가-힣](?:시|군|구|도))청(?=\s|$)/g, "$1");
  const places = new Set(entries.flatMap(p => p.district && p.region ? [`${p.region} ${p.district}`] : []));
  const words = text.split(/\s+/).filter(Boolean);
  // 띄어 쓴 기관 이름("서울 경제진흥원")을 붙인다. "부산 대학교"는 부산에 있는 대학들이다
  if (graph) for (let n = Math.min(4, words.length); n > 1; n--) for (let i = 0; i + n <= words.length; i++) {
    const whole = words.slice(i, i + n).join("");
    if (graph.orgsOf(whole).length && !(n === 2 && /^대학교?$|^대$/.test(words[i + 1]))) words.splice(i, n, whole);
  }
  for (const word of words) { const sido = sidos[word] ?? (Object.values(sidos).includes(word.replace(/시$/, "")) ? word.replace(/시$/, "") : ""); if (sido) { asked.region ||= sido; spots.add(word); } }
  const titled = (word: string) => entries.some(p => flat(p.name).includes(flat(word)));
  const known = (word: string) => entries.some(p => flat(p.name).includes(word) || flat(p.agency).includes(word));
  for (const raw of words) {
    if (sidos[raw] || Object.values(sidos).includes(raw.replace(/시$/, ""))) continue;
    if (raw === "전국") { asked.region ||= "전국"; spots.add(raw); continue; }
    const found = !asked.district && [...places].filter(p => { const [r, d] = p.split(" "); return (!asked.region || r === asked.region) && (d === raw || d.length > 2 && d.slice(0, -1) === raw); });
    if (found && found.length) {
      asked.district = found[0].split(" ")[1];
      spots.add(raw);
      if (found.length === 1) asked.region = found[0].split(" ")[0];
      continue;
    }
    const stage = stages.find(s => s.re.test(raw));
    if (stage) { asked.ages = stage.ages; asked.read.push(stage.label); continue; }
    if (idle.test(raw)) continue;
    const kind = kinds.find(k => k.re.test(raw));
    if (kind && graph) { asked.terms.push({ ...term(raw), kind: kind.type }); continue; }
    // "한양대가 운영하는": 조사를 떼고도 찾는다. 이름의 앞이나 뒤만 적은 기관은 사업 이름에 없는 말일 때만
    const spare = raw.replace(/(?:에서|이|가|은|는|의|와|과)$/, "");
    const orgs = graph && (senseOf(raw) || same[raw] ? [] : [graph.orgsOf(raw), graph.orgsOf(spare), titled(raw) ? [] : graph.orgsOf(raw, true)].find(o => o.length));
    if (orgs?.length) { asked.terms.push({ ...term(graph!.orgsOf(raw).length ? raw : graph!.orgsOf(spare).length ? spare : raw), sense: undefined, orgs }); continue; }
    // "자금을" "사무실이" 처럼 조사가 붙은 말
    const bare = raw.replace(/(?:으로|에서|이나|을|를|이|가|은|는|에|도|로|의)$/, "");
    const word = senseOf(raw) || same[raw] ? raw : senseOf(bare) || same[bare] ? bare : raw;
    if (idle.test(word)) continue;
    if (!senseOf(word) && !same[word] && !known(word)) {
      // "시제품제작비" "청년창업자금": 아는 낱말로 시작하면 나눠 읽는다
      let left = word; const parts: Term[] = [];
      while (left) {
        const at = starts.findIndex(re => re.test(left));
        if (at < 0) break;
        const [head] = left.match(starts[at])!;
        parts.push(term(head, senses[at])); left = left.slice(head.length).replace(/^(?:창업|지원)/, "");
      }
      if (parts.length && (!left || idle.test(left))) { asked.terms.push(...parts); continue; }
    }
    asked.terms.push(term(word));
  }
  asked.rest = query.trim().split(/\s+/).filter(w => !spots.has(w.toLowerCase())).join(" ");
  const [first, ...others] = asked.terms.length === 1 ? asked.terms[0].orgs ?? [] : [];
  asked.plain = first && others.every(o => o.parent === first.id) ? first.name : asked.rest;
  if (asked.region || asked.district) asked.read.unshift([asked.region, asked.district].filter(Boolean).join(" "));
  asked.read.push(...new Set(asked.terms.map(t => t.orgs && (t.orgs.length === 1 || t.orgs[1].parent === t.orgs[0].id) ? t.orgs[0].name : t.kind ? `${t.text === "tp" ? "테크노파크" : t.text} 운영` : t.sense?.label ?? (same[t.text] && !same[t.text].includes(t.text) ? same[t.text][0] : t.text.toUpperCase()))));
  return asked;
}

/** 이 공고가 그 말에 얼마나 맞는지: 이름 · 주는 것 · 쓰임이 맞으면 크고, 소개 글에 스치기만 하면 1 */
/** 이 말이 가리키는 운영사인지. 지역을 함께 적었으면 전국 사업에서는 그 지역의 기관만 */
const runs = (p: Entry, { orgs, kind }: Term, region: string) => p.role?.runs.filter(r => orgs ? orgs.includes(r.org)
  : r.org.type === kind && (!region || p.region !== "전국" || !r.org.region || r.org.region === region)) ?? [];
function match(p: Entry, fit: Fit | undefined, asked: Term, region = "") {
  const { words, sense, orgs, kind } = asked;
  const t = textOf(p, fit);
  let score = 0;
  if ((orgs || kind) && p.role) {
    const { lead, runs: all } = p.role;
    // 그곳만 운영하는 사업, 여럿 가운데 하나인 사업, 주관하는 사업 순서
    if (runs(p, asked, region).length) score = all.length < 4 ? 10 : all.length < 40 ? 8 : 6;
    else if (orgs && (lead && orgs.includes(lead) || all.some(r => r.lead && orgs.includes(r.lead)))) score = 7;
  }
  for (const w of words) {
    if (has(t.name, t.nameFlat, w)) score = Math.max(score, 10);
    else if (has(t.gives, t.givesFlat, w)) score = Math.max(score, 6);
    else if (has(t.org, t.orgFlat, w)) score = Math.max(score, sense ? 0 : 5);
    else if (has(t.rest, t.restFlat, w)) score = Math.max(score, 1);
  }
  if (!sense || !fit) return score;
  // 창업보육센터의 "창업카페"처럼 이름만 같은 말은 뜻으로만 찾는다
  if (sense.field?.includes("local") && /창업카페/.test(t.nameFlat)) score = 0;
  for (const cell of sense.cells ?? []) score = Math.max(score, [0, 5, 9][Math.floor(fills(p, fit, cell))]);
  if (sense.cells && score === 10 && !sense.cells.some(cell => fills(p, fit, cell))) score = 4;
  if (sense.who && (fit.who?.includes(sense.who) || sense.who === "youth" && (fit.amax ?? 99) <= 49)) score = Math.max(score, 9);
  if (sense.field && fit.field?.some(f => sense.field!.includes(f))) score = Math.max(score, fit.field.length > 3 ? 4 : fit.field.includes(sense.field[0]) ? 9 : 5);
  if (sense.type && fit.type === sense.type) score = Math.max(score, 9);
  return score;
}

export type Found = { list: Entry[]; /** list 앞에서부터 몇 건이 딱 맞는 사업인지. 그 뒤는 비슷한 사업 */ exact: number; notes: Map<number, Note>; read: string[] };
export type Note = { get: string; check: string[]; /** 찾은 기관과 이어진 까닭: "운영 한양대학교 · 2026년 명단" */ via?: string };

/** 신청할 때 볼 조건. 업력은 공고가 받는 구간으로 적는다 */
export function noteOf(p: Entry, fit: Fit | undefined) {
  if (!fit) return { get: "", check: [] };
  const age = [0, 1, 2, 3, 4].find(a => gate(p, fit, { age: a, have: [] }));
  const check = age === undefined ? [] : gate(p, fit, { age, have: [] })!.filter(c => !/등록 (전|후) 신청 여부/.test(c));
  const term = fit.reg !== "after" ? "" : fit.from ? `등록 후 ${fit.from}${fit.until ? ` ~ ${fit.until}년` : "년 이상"}` : fit.until ? `등록 후 ${fit.until}년 이내` : "사업자 등록 후";
  return { get: fit.get ?? "", check: [...term ? [term] : [], ...check] };
}

/** 기관으로 찾았을 때, 이 사업에서 그 기관이 맡은 자리 */
export function viaOf(p: Entry, asked?: Asked) {
  const about = asked?.terms.filter(t => t.orgs || t.kind) ?? [], orgs = about.flatMap(t => t.orgs ?? []);
  if (!about.length || !p.role) return;
  const run = about.map(t => runs(p, t, asked!.region)[0]).find(Boolean);
  if (run) return ["운영 " + run.org.name, run.place && !orgKey(p.name).includes(orgKey(run.place)) ? run.place : "", proof(run)].filter(Boolean).join(" · ");
  const lead = orgs.find(o => o === p.role!.lead || p.role!.runs.some(r => r.lead === o));
  return lead && "주관 " + lead.name;
}

type Options = { /** AI 추천: 말 가운데 하나만 맞아도 찾는다 */ any?: boolean; /** 창업자 사업이 아닌 것도 (관심사업에서 찾을 때) */ all?: boolean; asked?: Asked };
export function find(entries: Entry[], fits: Fits, query: string, { any = false, all = false, asked = understand(query, entries) }: Options = {}): Found {
  const { region, district, ages, terms, read } = asked, phrase = flat(query);
  const placed = !!(region || district), alone = placed && !terms.length && !ages.length;
  // "대출" "카페"처럼 뜻으로 찾는 말은 이름에 그 글자가 있다고 앞세우지 않는다
  const general = terms.length > 0 && terms.every(t => t.sense);
  const hits: { p: Entry; tier: number; s: number; n: number }[] = [];
  for (const p of entries) {
    const fit = fits[p.id], named = !placed && !general && phrase.length > 1 && (flat(p.name).includes(phrase) || phrase.length > 2 && !!p.also?.some(name => flat(name).includes(phrase)));
    if (fit?.x && !named && !all) continue;
    let here = 0;
    if (placed && !named) {
      const mine = !region || regionsOf(p).includes(region);
      if (mine && (!district || p.district === district)) here = district ? 12 : 6;
      else if (mine && district && !p.district && region) here = 3;
      // 지역만 적었으면 그 지역 사업만, 무엇이 필요한지도 적었으면 전국 사업도 뒤에
      else if (p.region !== "전국" || alone || region === "전국") continue;
    }
    const open = p.status !== "마감" && ages.length ? ages.some(age => gate(p, fit, { age, have: [] })) ? 1 : 0 : 1;
    if (!open && !named) continue;
    const scores = terms.map(t => match(p, fit, t, region)), met = scores.filter(s => s > 1).length;
    if (terms.length && !scores.some(Boolean) && !named) continue;
    const full = named || !terms.length || (any ? met > 0 : met === terms.length);
    const mentioned = new Set(terms.flatMap(t => [t.sense?.who, ...t.sense?.field ?? [], t.sense?.type]));
    const stage = ages.length ? (ages[0] ? fit?.from !== undefined || fit?.until !== undefined && fit.until <= 3 : fit?.reg === "before" || fit?.reg === "before?") ? 4 : 0 : 0;
    const s = (named ? 30 : 0) + scores.reduce((a, b) => a + b, 0) * 2 / (any ? 1 : Math.max(1, terms.length)) + here + stage + when[p.status] * 1.5
      - audience(fit, mentioned) - Math.min(noteOf(p, fit).check.length, 4) - (fit?.sme ? 2 : 0) + (p.region === "전국" && !placed ? 3 : 0);
    // 비슷한 사업은 흔한 말(시제품)보다 드문 말(반려동물)이 맞는 쪽을 먼저
    hits.push({ p, tier: full ? 1 : 0, s, n: scores.reduce((sum, x, i) => sum + (x > 1 ? terms[i].sense ? 1 : 2 : 0), 0) });
  }
  hits.sort((a, b) => b.tier - a.tier || (a.tier ? 0 : b.n - a.n) || b.s - a.s);
  const exact = hits.filter(h => h.tier), near = hits.filter(h => !h.tier);
  // 비슷한 사업: 딱 맞는 사업이 적을 때만 조금
  const more = exact.length >= 5 || near[0]?.p.status === "마감" ? [] : near.filter(h => h.n > 0).slice(0, 10);
  const list = [...exact, ...more].map(h => h.p);
  return { list, exact: exact.length, notes: new Map(list.map(p => [p.id, noteOf(p, fits[p.id])])), read };
}

/** 화면의 검색: 고른 조건으로 거르고, 적은 말은 뜻으로 찾는다. exact 는 results 앞에서부터 딱 맞는 사업의 수 */
export function search(entries: Entry[], filters: typeof initial, saved: number[], fits: Fits = {}, asked?: Asked) {
  const words = filters.recommended ? filters.keywords.join(" ") : filters.query;
  const { results: kept, counts } = filterCatalog(entries, filters, saved, true);
  // 칸을 고른 동안에는 그 칸의 순서를 그대로 쓴다
  if (!words.trim() || filters.cell) { const results = foldSeries(filters.cell ? kept : nearest(kept, filters.region, filters.district)); return { results, counts: count(results), exact: results.length, notes: undefined }; }
  const heard = { ...asked ?? understand(words, entries), region: filters.region, district: filters.district };
  const found = find(kept, fits, words, { any: filters.recommended, all: filters.savedOnly, asked: heard });
  // AI 추천의 낱말이 어느 공고에도 없으면 같은 분야 사업
  if (filters.recommended && !found.exact) { const results = foldSeries(kept); return { results, counts, exact: 0, notes: undefined }; }
  const fit = foldSeries(found.list.slice(0, found.exact)), shown = new Set(fit.map(p => p.series).filter(Boolean));
  const near = foldSeries(found.list.slice(found.exact)).filter(p => !p.series || !shown.has(p.series));
  const results = [...fit, ...near], notes = new Map<number, Note>(results.map(p => [p.id, { ...noteOf(p, fits[p.id]), via: viaOf(p, asked) }]));
  return { results, counts: count(results), exact: fit.length, notes };
}
/** 고른 곳에서 얼마나 가까운 사업인지: 그 시·군·구 0, 그 시·도 1, 전국 2 */
export const distance = (p: Entry, region: string, district: string) => district && p.district === district ? 0 : regionsOf(p).includes(region) ? 1 : 2;
/** 지역을 고르면 가까운 곳부터. 같은 거리에서는 신청 시기 그대로 */
const nearest = (list: Entry[], region: string, district: string) => region
  ? [...list].sort((a, b) => distance(a, region, district) - distance(b, region, district)) : list;
const count = (list: Entry[]) => { const n = topics.map(() => 0); list.forEach(p => p.links.forEach(i => n[i]++)); return n; };
