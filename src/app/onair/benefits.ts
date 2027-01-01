import type { Program } from "../support/catalog";

export const benefits = {
  biz: "사업화", grant: "지원금·비용", space: "입주 공간", investment: "투자·IR", loan: "융자·보증",
  training: "교육·상담", market: "판로·홍보", tech: "기술·제작", global: "해외 진출", event: "행사·네트워크", people: "인력", other: "기타 지원",
};
export type Benefit = keyof typeof benefits;
/** 지원 종류의 그림 */
export const symbols: Record<Benefit,string> = {
  grant:"M2 8h20v13H2zM6 8V4h12v4M7 12l2 6 3-6 3 6 2-6M6 15h12",
  space:"M3 21h18M5 21V5l10-2v18M15 9h4v12M9 8h2M9 12h2M9 16h2",
  investment:"M3 20V4M3 20h18M6 15l5-6 4 3 6-8M15 4h6v6",
  loan:"M12 2l9 4v5q0 7-9 11-9-4-9-11V6zM8 12l3 3 5-6",
  training:"M2 8l10-5 10 5-10 5zM6 11v6q6 5 12 0v-6M22 8v9",
  market:"M3 10h5l12-6v16L8 14H3zM8 10v4M6 14l2 6h3l-2-5",
  tech:"M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10",
  global:"M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2q-8 10 0 20 8-10 0-20",
  biz:"M5 21c0-6 2-12 7-18 5 6 7 12 7 18l-7-4zM12 8v4",
  event:"M4 6h16v15H4zM4 11h16M8 3v5M16 3v5M9 16h6",
  people:"M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M2 21q0-7 7-7t7 7M17 4a4 4 0 0 1 0 7M19 14q3 2 3 7",
  other:"M4 4h16v16H4zM8 9h8M8 14h6",
};

/** 분야 이름과 지원 종류. 이름은 창업지원사업 통합공고와 K-Startup이 쓰는 것이다 */
const fields: [RegExp, Benefit, string][] = [
  [/융자|보증|정책자금/, "loan", "융자·보증"], [/판로/, "market", "판로·해외진출"], [/R&D|기술개발/i, "tech", "기술개발(R&D)"],
  [/글로벌|해외/, "global", "글로벌"], [/인력/, "people", "인력"], [/시설|공간|보육/, "space", "시설·공간·보육"],
  [/행사|네트워크/, "event", "행사·네트워크"], [/멘토링|컨설팅|교육/, "training", "멘토링·컨설팅·교육"], [/사업화/, "biz", "사업화"],
];
/** 화면에 적는 지원 분야. 우리끼리 쓰던 이름은 공식 이름으로 바꾼다 */
export const fieldsOf = (p: Pick<Program,"form"|"official">) => p.official ||
  [...new Set((p.form||"").split(" · ").map(f=>fields.find(([word])=>word.test(f))?.[2] ?? f))].join(", ");

/** 받아 올 때 넣은 안내문. 받는 것이 아니므로 혜택 자리에 쓰지 않는다 */
const notes = /(?:모집 (?:대상|유형)은 [^.]*?입니다\.\s*)?지원 (?:조건|내용|대상)과 [^.]*확인해 주세요\.?|사업 내용은 [^.]*확인해 주세요\.?|\d{4}-\d\d-\d\d 게시[^.]*\./g;
export const withoutNotes = (benefit: string) => benefit.replace(notes, "").trim();
/** 창업자가 받는 사업이 아니라 그 사업을 맡을 곳을 찾는 공고 */
const seats: [RegExp, string][] = [
  [/공급(?:기업|업체)[^|]*모집/, "공급기업 모집"], [/(?:주관|운영|수행|전담|교육|멘토|위탁|전문)기관[^|]*(?:모집|선정|공모)|운영사업자[^|]*모집|민간참여자/, "운영기관 모집"],
];
/** 혜택이 적혀 있지 않은 공고에는 누구를 모집하는지 적는다 */
export const EMPTY = "세부 혜택은 공고문 참고";
export function targetLine(p: Pick<Program,"target"|"msit">) {
  if (p.msit) return [p.msit.posted.slice(5).replace("-",".")+" 게시", p.msit.department].filter(Boolean).join(" · ");
  const who = (p.target||"").replace(/\s*\(세부 자격은 원문 확인\)/,"").trim();
  return !who || /공고문 확인|원문에서 확인/.test(who) ? "" : "대상 "+who.replace(/창업벤처/,"창업·벤처기업");
}

const money=/\d[\d,.]*\s*(?:천|백|만|억|천만|백만)?\s*원/;

export function deadlineLabel(end: string | undefined, minute: string) {
  if (!end) return "일정 확인";
  const day = (s: string) => Date.UTC(+s.slice(0,4), +s.slice(4,6)-1, +s.slice(6,8));
  const days = (day(end)-day(minute))/86400000;
  return end < minute ? "마감" : days === 0 ? "오늘 마감" : "D-"+days;
}

// 공고의 혜택 본문을 우선한다. 자격 요건·사업 배경에 쓰인 금액은 혜택으로 쓰지 않는다.
export function benefitOf(p: Pick<Program,"name"|"form"|"benefit"|"official"|"semas"|"fanfan"|"kocca"|"msit">) {
  const source = (p.benefit || "").replace(notes, "").split(/\s*\|\s*개요|※|신청\s*(?:방법|기간|대상|자격)/)[0].trim();
  const text = [p.name,source].join(" ").replace(/\s/g,"");
  const form = (p.form || "").replace(/\s/g,"");
  let type: Benefit = "other";
  let label = "";
  const loan = /전용보증|나눔보증|임팩트보증|보증프로그램|특례보증|융자|대출|이차보전|이자차액|신용보증|정책자금/;
  const subsidy = /사회보험료지원|지원금|보조금|사업화자금|사업화비|제작비지원|비용지원|비용의\d+%|바우처|장려금|수수료지원|보증료지원|임[차대]료(?:지원|최대|월?\d)|정착금|창업자금지원/;
  const space = /입주기업|입주자|입주공간|사무공간|공유오피스|입주모집|입주지원|입주사|공간제공|코워킹|창업공간/;
  const ir = /투자유치|투자연계|투자지원|투자상담|투자자매칭|데모데이|IR피칭|IR역량|IR컨설팅|투자펀드/i;
  if (/보증기금연계|특례보증및보증료|보증\(대출\)/.test(text)) type="loan";
  else if (/보증료지원|보증수수료지원|투자유치보조금/.test(text)) type="grant";
  else if (loan.test(text)) type="loan";
  else if (subsidy.test(text)) type="grant";
  else if (space.test(text)) type="space";
  else if (/직접투자/.test(text) || ir.test(text)) type="investment";
  else if (loan.test(form)) type="loan";
  else if (/멘토링|교육|컨설팅|아카데미|상담/.test(text+form)) type="training";
  else if (/마케팅|판로|홍보|전시회|수출/.test(text+form)) type="market";
  else if (/시제품|기술개발|특허|장비|R&D/i.test(text+form)) type="tech";
  else if (form==="글로벌진출") type="global";
  else if (space.test(form)) type="space";
  else if (ir.test(form) || /직접투자/.test(form)) type="investment";
  if (type==="other") type=fields.find(([word,kind])=>["biz","event","people"].includes(kind)&&word.test(form))?.[1]??type;
  // 판판대로는 판로 지원만 모은 곳이다
  if (type==="other" && (p.fanfan || /참가\s*(?:브랜드|기업|업체)|박람회|페어|전시/.test(p.name))) type="market";
  if (type==="investment") {
    if (/직접투자/.test(source.replace(/\s/g,""))) label=/직접투자(검토|가능|심사|기회)/.test(text)?"직접투자 검토":"직접투자";
    else label=/투자상담/.test(text)?"IR·투자 상담":/IR|데모데이/i.test(text)?"IR·데모데이":"투자 연계";
  }
  if (type==="grant") {
    if (/임[차대]료/.test(text) && /경영환경개선/.test(text)) label="창업 비용 지원";
    else if (/바우처/.test(text)) label="바우처";
    else if (/보증료|보증수수료/.test(text)) label="보증료 지원";
    else if (/보조금/.test(text)) label="보조금";
    else if (/임[차대]료/.test(text)) label="임대료 지원";
    else if (/정착지원금/.test(text)) label="정착지원금";
    else if (/비용/.test(text)) label="비용 지원";
    else if (/창업자금지원/.test(text)) label="창업자금";
  }
  if (type==="loan") {
    if (/보증기금연계/.test(text)) label="융자·이자 지원";
    else if (/특례보증및(?:보증료|수수료)|특례보증.*및특례보증수수료/.test(text)) label="보증·수수료 지원";
    else if (/보증/.test(text)) label=/이차보전/.test(text)?"보증·이자 지원":"보증 지원";
    else label=/이차보전|이자차액|이자지원/.test(text)?"대출이자 지원":"융자 지원";
  }
  if (type==="space" && /공유오피스/.test(text)) label="공유오피스";
  if (type==="tech" && /시설하우스/.test(text)) label="시설·장비 지원";
  if (type==="other") label=p.form?.split(" · ")[0].replace(/^기타$/,"") || benefits.other;
  if (p.semas || p.fanfan || p.kocca || p.msit) label=seats.find(([word])=>word.test(p.name))?.[1] ?? label;
  // 요약에는 한도와 자부담 조건을 함께 남긴다. 상세 화면에는 공고 원문을 사용한다.
  const parts=source.split(/\s+(?:\/\s*)?[-·]\s+|\s+\/\s+/).map(s=>s.trim()).filter(Boolean);
  const eligibleParts=parts.filter(s=>!/매출|자본금|등록비|납입|참가비|이상인|가입비|예산총액|총사업비|자격|공고일|등록증|신청일|대상자|신청자|공고문|참조|(?:자부담|본인\s*부담)(?!.*지원)|분야$/.test(s));
  const amount=eligibleParts.find(s=>money.test(s));
  const concrete=eligibleParts.find(s=>s.length>=5);
  const specific=eligibleParts.find(s=>/시설하우스|사용용도|임대료\(|계약 후/.test(s));
  const detail = (((type==="grant" || type==="loan") && amount) || specific || concrete || EMPTY)
    .replace(/^-\s*/, "").replace(/^지원자금 사용용도\s*:\s*/, "")
    .replace(/(?<![\d,.])(\d{1,5})\s*백만원/g, (_, n) => (Number(n)*100).toLocaleString("ko-KR")+"만 원")
    .replace(/,\s*[^,]*\d+$/, "").replace(/\s*\/\s*$/, "");
  // 공식 분류가 있으면 그것이 카드의 종류다. 글에서 읽은 종류는 함께 찾아지는 조건으로만 쓴다.
  const official = p.official && fields.find(([word])=>word.test(p.official!))?.[1];
  if (official && official!==type) return { type:official, label:benefits[official], detail, also:type };
  return { type, label:label||benefits[type], detail:detail===label?"":detail, also:undefined };
}

// 복합 지원의 세부 항목도 검색한다. 소개 문구나 신청 자격에 언급된 활동은 제외한다.
const additional: [Benefit,RegExp][] = [
  ["global", /(?:글로벌|해외)(?:진출|시장개척|마케팅|파트너링|바이어|전시|판로|박람회|현지화)|수출(?:상담|마케팅|바우처|용홍보|지원|용포트폴리오)/],
  ["space", /입주공간|창업공간제공|사무공간(?:제공|지원)|공유오피스/],
  ["grant", /사업화(?:비|자금)|제작비지원|바우처|수수료지원|보증료지원|임[차대]료지원|기술최적화자금/],
  ["investment", /투자(?:유치지원|상담|연계|자매칭|지원)|직접투자|데모데이|IR피칭/i],
  ["training", /멘토링|컨설팅|교육(?:비?지원|제공|프로그램)|창업교육/],
  ["tech", /시제품(?:제작|개발)|기술개발지원|특허출원|시험분석|산업재산권출원/],
  ["market", /판로(?:개척|지원)|홍보지원|마케팅(?:비|지원)|전시회참가/],
  ["loan", /특례보증|정책자금융자|대출이자지원|이차보전/],
];

export function benefitTypes(primary:Benefit, benefit:string, items:string[] = [], also?:Benefit) {
  const summary=(benefit||"").split(/\s*\|\s*개요|※|신청\s*(?:방법|기간|대상|자격)/)[0];
  const words=[summary,...items].join("|").replace(/\s/g,"");
  const matches=new Set<Benefit>([primary]);
  for (const [type,pattern] of additional) if (pattern.test(words)) matches.add(type);
  if(also==="grant"||also==="space"||also==="investment") matches.add(also);
  if(matches.size>1) matches.delete("other");
  return matches;
}

/** 혜택이 구체적인 공고를 종류별로 한 건씩 고른다. 같은 조건에서는 마감이 빠른 공고가 먼저다. */
export function curate<T extends {type:Benefit;detail?:string}>(rows:T[], limit=6) {
  const best=new Map<Benefit,T>();
  const score=(s="")=>money.test(s)||/\d+%/.test(s)?2:s.startsWith("세부 혜택")?0:1;
  for (const row of rows) {
    if(row.type==="other") continue;
    const current=best.get(row.type);
    if (!current || score(row.detail)>score(current.detail)) best.set(row.type,row);
  }
  const first=(Object.keys(benefits) as Benefit[]).flatMap(k=>best.has(k)?[best.get(k)!]:[]);
  const rest=rows.filter(r=>best.get(r.type)!==r);
  return [...first,...rest].slice(0,limit);
}
