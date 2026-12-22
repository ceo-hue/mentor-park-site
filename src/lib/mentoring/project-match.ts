import { PROJECT_MODES, PROJECT_TOPICS, type ProjectMode, type TeamProject } from "./inquiries";

export type Expert = {slug:string; name:string; photo:string; tags:string[]};
type Field = typeof PROJECT_TOPICS[number];
type Rule = { primary: RegExp; related: RegExp };
const fields: Record<Exclude<Field,"기타">,Rule> = {
  "법인 설립": {primary:/법인 설립|창업기업 보육|초기 사업화/,related:/창업 멘토링|경영 컨설팅|기술창업/},
  "PMF·고객 검증": {primary:/PMF|고객 검증|소비자 조사/,related:/시장조사|시장 진입|비즈니스 모델/},
  "MVP·바이브 코딩": {primary:/바이브 코딩|시제품|MVP|PoC/i,related:/생성형 AI|제품 개발|산업디자인/},
  "B2B 영업": {primary:/B2B|영업/,related:/시장 진입|유통|수출|사업전략/},
  "사업 제휴": {primary:/제휴|기술거래|파트너십/,related:/기술사업화|해외진출|시장 진입|유통/},
  "IR·투자 유치": {primary:/IR|투자유치|투자 유치|투자심사|피치덱/i,related:/초기투자|발표|기술평가/},
  "사업계획서": {primary:/사업계획서/,related:/사업계획|비즈니스 모델|시장조사/},
};
// 협업 방식은 분야가 맞는 후보 사이의 우선순위에만 사용한다. 수행 가능 여부는 운영자가 확인한다.
const strengths: Record<ProjectMode,RegExp> = {
  "자문형": /컨설팅|멘토링|투자심사|전략|평가|모델|연구|분석/,
  "공동 실행형": /보육|검증|PMF|사업화|피칭|발표|창업|제휴|액셀러레이팅/,
  "수행형": /영업|유통|개발|시제품|코딩|조사|거래|디자인|자동화|피치덱|피치·덱|수출/,
};

export function projectMode(value:unknown): ProjectMode | undefined {
  return PROJECT_MODES.find(m=>m===value);
}

export function recommend(pool:Expert[],topics:string[],mode?:ProjectMode) {
  const wanted=PROJECT_TOPICS.filter((topic):topic is Exclude<Field,"기타">=>topic!=="기타"&&topics.includes(topic));
  const candidates=pool.flatMap(expert=>{
    const matches=wanted.flatMap(topic=>{
      const rule=fields[topic];
      const exact=expert.tags.find(tag=>rule.primary.test(tag));
      const tag=exact??expert.tags.find(tag=>rule.related.test(tag));
      return tag?[{topic,tag,points:exact?8:4}]:[];
    });
    if(!matches.length) return [];
    const strength=mode?expert.tags.find(tag=>strengths[mode].test(tag)):undefined;
    const points=matches.reduce((sum,m)=>sum+m.points,0)+(strength?3:0);
    return [{expert,matches,strength,points}];
  });
  // 여러 분야를 고르면 아직 다루지 못한 분야에 적합한 후보를 우선한다.
  const covered=new Set<string>();
  const picks=[];
  while(candidates.length && picks.length<3) {
    const score=(c:typeof candidates[number])=>c.points+c.matches.reduce((n,m)=>n+(covered.has(m.topic)?0:m.points*2),0);
    candidates.sort((a,b)=>score(b)-score(a));
    const best=candidates.shift()!;
    best.matches.forEach(m=>covered.add(m.topic));
    const evidence=[...new Set([...best.matches.map(m=>m.tag),...(best.strength?[best.strength]:[])])];
    picks.push({expert:best.expert, reason:evidence.slice(0,3).join(" · "), fields:best.matches.map(m=>m.topic)});
  }
  return picks;
}

export function teamBrief(q:TeamProject,slug:string) {
  const members=q.details?.assignment?.members;
  if(q.kind!=="project" || q.details?.event || !members?.includes(slug)) return null;
  return {id:q.id,role:members[0]===slug?"담당 멘토":"프로젝트팀",members,
    topics:q.details?.topics??[],stage:q.details?.stage,mode:q.details?.mode,status:q.status,at:q.details?.assignment?.at};
}
