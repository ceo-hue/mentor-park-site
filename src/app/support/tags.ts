import type { Program } from "./catalog";
import { accepts, cellIds, fills, labels, type Cell, type Fit } from "./plan";
import type { OrgType, Role } from "./relations";

/** 해시태그: 관계 자료에서 뽑는 네 묶음. 같은 묶음 안에서는 하나라도, 묶음끼리는 모두 맞는 사업을 찾는다 */
const needs: Partial<Record<Cell, string>> = {
  fund: "사업화자금", space: "입주공간", proto: "시제품", learn: "멘토링·교육", invest: "투자유치", loan: "융자·보증", promo: "마케팅", sales: "판로개척",
  rnd: "기술개발", ip: "특허", poc: "실증", market: "시장검증", model: "수익모델", team: "인건비", contest: "경진대회",
};
const abroad = "해외진출";
const people: Record<string, string> = { ...labels.who, student: "대학생", small: labels.type.small, social: "사회적기업" };
delete people.restart;      // 재창업은 창업 단계의 "재도전"으로
const fields: Record<string, string> = Object.fromEntries(Object.entries(labels.field).filter(([id]) => id !== "social").map(([id, name]) => [id, name.replaceAll(" · ", "·")]));
const runners: Record<OrgType, string> = { "대학": "대학", "창조경제혁신센터": "창조경제혁신센터", "테크노파크": "테크노파크", "진흥원·공공기관": "진흥원·공공기관", "정부·지자체": "지자체·부처", "협회·단체": "협회·단체", "투자사": "투자사", "민간 운영사": "민간기업" };

export const stageTags = ["예비창업", "초기창업", "도약", "재도전"];
export const tagGroups = [
  { name: "필요한 것", tags: [...Object.values(needs), abroad] },
  { name: "창업 단계", tags: stageTags },
  { name: "대상", tags: [...new Set([...Object.values(people), ...Object.values(fields)])] },
  { name: "운영하는 곳", tags: Object.values(runners) },
];
/** 지원 분야(catalog 의 topics) 순서대로, 같은 뜻의 해시태그: AI 추천과 다른 화면의 링크도 같은 태그로 찾는다 */
export const topicTags = [["사업화자금"], ["시제품", "기술개발"], ["입주공간"], ["투자유치"], ["멘토링·교육"], ["마케팅", "판로개척"], ["융자·보증"], [abroad]];
export const groupOf = (tag: string) => tagGroups.findIndex(g => g.tags.includes(tag));

/** 공고의 자격을 읽어 둔 사업은 그 자격으로, 아니면 공고에 적힌 단계로. 등록 전후가 불확실한 쪽("after?"의 등록 전)은 공고에 적혀 있을 때만 */
export function stagesOf(p: Program, fit?: Fit) {
  const written = (s: string) => p.stage.includes(s.replace("창업", ""));
  const unsure = (age: number) => fit?.reg === "?" || fit?.reg === (age ? "before?" : "after?");
  return stageTags.filter((s, i) => i > 2 ? fit?.who?.includes("restart") || written(s)
    : [[0], [1, 2], [3]][i].some(age => fit?.reg && !unsure(age) ? accepts(fit, age) : written(s) && (!fit || accepts(fit, age))));
}

const order = tagGroups.flatMap(g => g.tags);
export function tagsOf(p: Program & { links: number[] }, fit?: Fit, role?: Role) {
  const mine = new Set([
    ...cellIds.flatMap(cell => { const tag = needs[cell]; return tag && fills(p, fit, cell) ? [tag] : []; }),
    ...p.links.includes(7) ? [abroad] : [],
    ...stagesOf(p, fit),
    ...[...fit?.who ?? [], ...fit?.type ? [fit.type] : [], ...fit?.type !== "social" && fit?.field?.includes("social") ? ["social"] : []].flatMap(id => people[id] ?? []),
    // 네 업종 넘게 받는 사업은 업종을 가리지 않는 것과 같다
    ...(fit?.field && fit.field.length < 4 ? fit.field : []).flatMap(id => fields[id] ?? []),
    ...role?.runs.map(r => runners[r.org.type]) ?? [],
  ]);
  return order.filter(tag => mine.has(tag));
}

/** 고른 해시태그에 맞는지 */
export const tagged = (tags: string[], chosen: string[]) => tagGroups.every(({ tags: group }) => {
  const mine = chosen.filter(tag => group.includes(tag));
  return !mine.length || mine.some(tag => tags.includes(tag));
});
