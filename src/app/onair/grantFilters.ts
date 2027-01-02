import { openWord, getStatus } from "../support/catalog";
import { benefits, benefitOf, benefitTypes, curate, type Benefit } from "./benefits";
import type { Item } from "./directory";
import { originOf, type Origin } from "./origin-list";
import { withoutExcluded, yearsIn } from "@/lib/support/founders";

// 한 공고에 여러 대상이 있을 수 있다. 기관명·혜택 본문만으로 신청 자격을 추측하지 않는다.
const audiencePatterns = {
  예비창업자: /예비창업|예비(?:및|또는|[~∼])|창업예정|창업준비|창업희망/,
  초기창업기업: /초기창업|창업초기/,
  "도약기 창업기업": /도약기|창업도약/,
  청년: /청년|만?39세이하|[~∼]만?39세/,
  "중장년·시니어": /중장년|신중년|시니어|중년창업/,
  소상공인: /소상공인|소공인/,
  중소기업: /중소기업|중소벤처기업(?!부|진흥)/,
  "여성창업·기업": /여성(?:예비)?(?:창업|기업|소상공인|사업자|대표|벤처|경영인|BI기업)|창업여성|여성이대표/i,
  여성벤처: /여성벤처|여성(?:대표|기업인)인?벤처/,
  소셜벤처: /소셜벤처|socialventure/i,
  사회적기업: /사회적기업/,
  "협동조합·마을기업": /협동조합|마을기업/,
  장애인기업: /장애인(?:예비)?(?:기업|창업|사업자|소상공인|대표)/,
  재창업: /재창업|재도전|재기창업/,
  "대학생·연구자": /대학(?:원)?생|재학생|연구자|연구원창업|교원창업/,
  외국인: /외국인|외국국적|외국창업자|특별귀화|notakoreannational/,
  제대군인: /제대군인|전역(?:예정)?군인|전역예정자/,
};
export const regions = ["전국","서울","경기","인천","부산","대구","광주","대전","울산","세종","강원","충북","충남","전북","전남","경북","경남","제주"] as const;
type Region = (typeof regions)[number];
type Audience = keyof typeof audiencePatterns;
const audiences = Object.keys(audiencePatterns) as Audience[];
const types = Object.keys(benefits) as Benefit[];
/** 기관과 사업의 이름, 채용할 사람을 뜻하는 말이라 신청하는 사람으로 읽지 않는다. 「」 안은 법과 문서의 이름이다 */
const NOT_WHO = /여성기업종합지원센터|한국여성벤처협회|장애인기업종합지원센터|청년해냄센터|청년창업사관학교|청년일자리도약장려금|여성인력개발센터/g;
const normalize = (text:string) => text.normalize("NFKC").replace(/[\s·ㆍ()（）-]/g,"").toLowerCase();

export const defaultGrants: {benefit:Benefit|"all"; audience:Audience|"all"; rolling:boolean; /** 신청할 수 있는 공고 대신 마감된 공고를 본다 */ past:boolean; region:Region|"all"; /** 지도에서 더 들어간 시·군·구 */ district:string; nation:boolean; /** 공고를 받아 온 기관 */ origin:Origin|"all"} = {
  region:"all", district:"", nation:false, benefit:"all", audience:"all", rolling:false, past:false, origin:"all",
};

export function grantRows(items:Item[], minute:string) {
  return items.map(item=>{
    const p=item.notice!;
    const main=benefitOf(p);
    const offers=benefitTypes(main.type,p.benefit,p.highlights?.items,main.also);
    const eligibility=[p.name.replace(NOT_WHO,""),withoutExcluded(p.target).replace(NOT_WHO,"").replace(/「[^」]*」|중소기업창업법/g,""),...(p.highlights?.eligibility ?? [])].join("|");
    const words=normalize(eligibility).replace(/(?:^|[|,;])[^|,;]*제외[^|,;]*/g,"");
    // K-스타트업 공고의 창업 기간은 받아 올 때 공식 자료와 글을 맞춰 정했다. 나머지는 글에서 읽는다.
    const years=p.official ? p.stage.split(" · ") : yearsIn(eligibility);
    const groups=audiences.filter(key=>key==="예비창업자"&&p.official ? years.includes("예비")
      : key==="초기창업기업" ? years.includes("초기") : key==="도약기 창업기업" ? years.includes("도약")
      : key==="청년"&&/청년일자리도약장려금/.test(p.name) ? false : audiencePatterns[key].test(words));
    const detail=p.highlights?.terms.join(" ") || main.detail;
    const text=normalize([p.name,eligibility,item.place,p.agency,p.host,main.label,detail,p.form,p.official,p.by,p.benefit,
      ...(p.highlights?.items ?? []),...groups,...Array.from(offers,k=>benefits[k])].join("|"));
    const undated=getStatus(p,minute)==="수시 공고";
    const areas=p.region.split(/\s*·\s*/);
    return {areas,item,origin:originOf(p.source),...main,detail,text,groups,offers,undated,rolling:undated||!!openWord(p)};
  });
}

export function filterGrants(rows:ReturnType<typeof grantRows>, selection:typeof defaultGrants, query="", /** 고른 기관의 공고만 */ only?:Set<string>, /** 핀을 꽂은 곳의 공고만. 한 기관만 볼 때는 쓰지 않는다 */ pins?:readonly Origin[]) {
  const term=normalize(query);
  const {benefit,audience,rolling,region,district,nation,origin}=selection;
  const byRegion=(r:typeof rows[number])=>region==="all"||(r.areas.includes(region)&&(!district||r.item.notice!.district===district))||(nation&&r.areas.includes("전국"));
  const byBenefit=(r:typeof rows[number])=>benefit==="all"||r.offers.has(benefit);
  const byAudience=(r:typeof rows[number])=>audience==="all"||r.groups.includes(audience);
  const matches=only ? rows.filter(r=>only.has(r.item.id)) : term ? rows.filter(r=>r.text.includes(term)) : rows;
  const byOrigin=(r:typeof rows[number])=>origin==="all"?!pins?.length||pins.includes(r.origin):r.origin===origin;
  const kept=rolling ? matches.filter(r=>r.rolling) : matches;
  const base=kept.filter(byOrigin);
  /** 고를 수 있는 기관과 그 공고 수. 지금 조건에 없는 기관도 0으로 남긴다 */
  const originCounts=new Map<Origin,number>(rows.map(r=>[r.origin,0]));
  if(origin!=="all"&&!originCounts.has(origin)) originCounts.set(origin,0);
  for(const r of kept) if(byRegion(r)&&byBenefit(r)&&byAudience(r)) originCounts.set(r.origin,originCounts.get(r.origin)!+1);
  const local=base.filter(byRegion);
  const forBenefit=local.filter(byAudience);
  const forAudience=local.filter(byBenefit);
  const forRegion=base.filter(r=>byBenefit(r)&&byAudience(r));
  const filtered=forBenefit.filter(byBenefit);
  return {
    filtered,
    originCounts,
    rollingCount:matches.filter(r=>r.rolling && byOrigin(r) && byBenefit(r) && byAudience(r) && byRegion(r)).length,
    regionOptions:[{id:"all" as const,label:"전체",count:forRegion.length},
      ...regions.map(id=>id===region&&district?{id,label:id+" "+district,count:filtered.length}
        :{id,label:id as string,count:forRegion.filter(r=>r.areas.includes(id)||(nation&&r.areas.includes("전국"))).length})],
    benefitOptions:[{id:"all" as const,label:"전체",count:forBenefit.length},
      ...types.map(id=>({id,label:benefits[id],count:forBenefit.filter(r=>r.offers.has(id)).length})).filter(o=>o.id!=="other"||o.count||benefit==="other")],
    audienceOptions:[{id:"all" as const,label:"전체",count:forAudience.length},
      ...audiences.map(id=>({id,label:id,count:forAudience.filter(r=>r.groups.includes(id)).length}))],
    active:!!only || !!term || rolling || origin!=="all" || region!=="all" || benefit!=="all" || audience!=="all",
  };
}

/** 공고가 있는 곳. 지도가 짚을 수 없는 전국 공고는 비운다 */
export const spotsOf=({region,district}:{region:string;district:string})=>region.split(/\s*·\s*/).filter(r=>r!=="전국"&&(regions as readonly string[]).includes(r)).map((r,_,all)=>({region:r,district:all.length===1?district:""}));

/** 고른 지역의 공고를 먼저, 어디서나 신청하는 전국 공고를 뒤에 둔다. 저마다의 차례는 그대로다 */
export const regionFirst=<T extends {areas:string[]},>(rows:T[], region:string)=>region==="all"?rows:[...rows.filter(r=>r.areas.includes(region)),...rows.filter(r=>!r.areas.includes(region))];

/** 마감된 공고는 최근에 끝난 것부터. 끝난 날이 자료에 없으면 맨 뒤에 둔다 */
export function pastOrder(rows:ReturnType<typeof grantRows>) {
  const at=(r:typeof rows[number])=>r.item.notice!.end??"";
  return [...rows].sort((a,b)=>at(b).localeCompare(at(a)));
}

/** 마감이 가까운 순서. 같은 날에는 융자·보증을 뒤에 둔다 */
export function grantOrder(rows:ReturnType<typeof grantRows>) {
  const at=(r:typeof rows[number])=>r.undated?"9":r.item.notice!.end?.slice(0,8)||"99";
  return [...rows].sort((a,b)=>at(a).localeCompare(at(b))||Number(a.type==="loan")-Number(b.type==="loan"));
}

export function grantPreview(all:ReturnType<typeof grantRows>, limit:number) {
  // 광장 홈에는 받는 것이 분명히 적힌 공고를 먼저 보인다
  const clear=all.filter(r=>r.item.notice!.highlights?.terms.length);
  const rows=clear.length>=limit?clear:all;
  const chosen=curate(rows,limit);
  if (chosen.length && !chosen.some(r=>r.rolling)) {
    const [rolling]=curate(rows.filter(r=>r.rolling),1);
    if (rolling) chosen[chosen.length-1]=rolling;
  }
  return chosen;
}
