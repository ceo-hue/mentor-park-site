import { getStatus } from "../support/catalog";
import { benefits, benefitOf, benefitTypes, curate, type Benefit } from "./benefits";
import type { Item } from "./directory";

// 한 공고에 여러 대상이 있을 수 있다. 기관명·혜택 본문만으로 신청 자격을 추측하지 않는다.
const audiencePatterns = {
  예비창업자: /예비창업|창업예정|창업준비|창업희망/,
  초기창업기업: /초기창업|창업초기|(?:창업|업력)(?:후)?3년(?:이내|미만)/,
  청년: /청년/,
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
  외국인: /외국인|외국국적|외국창업자/,
  제대군인: /제대군인|전역(?:예정)?군인|전역예정자/,
};
type Audience = keyof typeof audiencePatterns;
const audiences = Object.keys(audiencePatterns) as Audience[];
const types = Object.keys(benefits) as Benefit[];
const normalize = (text:string) => text.normalize("NFKC").replace(/[\s·ㆍ()（）-]/g,"").toLowerCase();

export const defaultGrants: {benefit:Benefit|"all"; audience:Audience|"all"; rolling:boolean} = {
  benefit:"all", audience:"all", rolling:false,
};

export function grantRows(items:Item[], minute:string) {
  return items.map(item=>{
    const p=item.notice!;
    const main=benefitOf(p);
    const offers=benefitTypes(main.type,p.benefit,p.highlights?.items);
    const eligibility=[p.name.replace(/여성기업종합지원센터|한국여성벤처협회|장애인기업종합지원센터/g,""),p.target,...(p.highlights?.eligibility ?? [])].join("|");
    const words=normalize(eligibility).replace(/(?:^|[|,;])[^|,;]*제외[^|,;]*/g,"");
    const groups=audiences.filter(key=>audiencePatterns[key].test(words));
    const detail=p.highlights?.terms.join(" ") || main.detail;
    const text=normalize([p.name,eligibility,item.place,p.agency,p.host,main.label,detail,p.form,p.benefit,
      ...(p.highlights?.items ?? []),...groups,...Array.from(offers,k=>benefits[k])].join("|"));
    return {item,...main,detail,text,groups,offers,rolling:getStatus(p,minute)==="수시 공고"};
  });
}

export function filterGrants(rows:ReturnType<typeof grantRows>, selection:typeof defaultGrants, query="") {
  const term=normalize(query);
  const {benefit,audience,rolling}=selection;
  const byBenefit=(r:typeof rows[number])=>benefit==="all"||r.offers.has(benefit);
  const byAudience=(r:typeof rows[number])=>audience==="all"||r.groups.includes(audience);
  const matches=term ? rows.filter(r=>r.text.includes(term)) : rows;
  const base=rolling ? matches.filter(r=>r.rolling) : matches;
  const forBenefit=base.filter(byAudience);
  const forAudience=base.filter(byBenefit);
  const filtered=forBenefit.filter(byBenefit);
  return {
    filtered,
    rollingCount:matches.filter(r=>r.rolling && byBenefit(r) && byAudience(r)).length,
    benefitOptions:[{id:"all" as const,label:"전체",count:forBenefit.length},
      ...types.map(id=>({id,label:benefits[id],count:forBenefit.filter(r=>r.offers.has(id)).length}))],
    audienceOptions:[{id:"all" as const,label:"전체",count:forAudience.length},
      ...audiences.map(id=>({id,label:id,count:forAudience.filter(r=>r.groups.includes(id)).length}))],
    active:!!term || rolling || benefit!=="all" || audience!=="all",
  };
}

export function grantPreview(rows:ReturnType<typeof grantRows>, limit:number) {
  const chosen=curate(rows,limit);
  if (chosen.length && !chosen.some(r=>r.rolling)) {
    const [rolling]=curate(rows.filter(r=>r.rolling),1);
    if (rolling) chosen[chosen.length-1]=rolling;
  }
  return chosen;
}
