import type { Benefit } from "./benefits";

/** 공고 카드의 그림. 이름에 분야가 적혀 있으면 그 분야, 없으면 받는 것의 그림이다 */
const fields: [RegExp, string][] = [
  [/탄소|에너지|기후|환경|그린/, "clean-energy"], [/농업|농식품|축산|수산|푸드|식품/, "agritech"], [/바이오|의료|헬스|제약/, "biotech"],
  [/로봇|드론/, "robot"], [/모빌리티|자동차|물류/, "mobility"], [/소상공인|전통시장|상권|점포/, "local-shop"], [/패션|섬유|의류/, "fashion"],
  [/게임|e스포츠/, "gaming"], [/콘텐츠|영상|방송|음악|웹툰/, "media"], [/뷰티|화장품/, "beauty"], [/AI|인공지능|반도체|데이터|클라우드/, "compute"],
  [/커머스|온라인\s*(?:판로|판매)|쇼핑/, "commerce"],
];
const kinds: Record<Benefit, string> = {
  biz: "manufacturing", grant: "finance", space: "campus", investment: "finance", loan: "finance", training: "education",
  market: "marketing", tech: "compute", global: "export", event: "media", people: "education", other: "campus",
};
export const pictureOf = (title: string, type: Benefit) => `/planet/${fields.find(([word]) => word.test(title))?.[1] ?? kinds[type]}.webp`;
