import { brand } from "@/content/site";
import { siteUrl } from "@/lib/site-url";

const full = (path: string) => new URL(path, siteUrl).href;
/** 온에어플래닛이 누구인가. 모든 화면의 요약에 함께 담아, 정보만 떼어 가도 누가 정리했는지 남게 한다 */
export const company = {
  "@type": "Organization", "@id": full("/#organization"), name: brand.nameKo, alternateName: brand.nameEn, url: full("/"),
  logo: full("/icon.png"), slogan: brand.creed, email: brand.email, description: brand.about,
  knowsAbout: ["정부지원사업", "창업지원금", "스타트업 투자사", "창업 공간", "창업 멘토링", "IR", "PMF"],
};
export const website = { "@type": "WebSite", "@id": full("/#website"), name: brand.nameKo, alternateName: brand.nameEn, url: full("/"), inLanguage: "ko", publisher: { "@id": company["@id"] } };
/** 이 화면을 펴낸 곳. more에는 바탕이 된 원문처럼 그 화면에만 있는 것을 적는다 */
export const branded = (name: string, description: string, path: string, more: object = {}) => [
  { "@type": "WebPage", "@id": full(path) + "#page", url: full(path), name, description, inLanguage: "ko", isPartOf: website, publisher: { "@id": company["@id"] }, creditText: brand.nameKo, ...more },
  company,
];

/** 검색엔진과 AI가 읽는 내용 요약(schema.org). 화면에 보이는 사실만 담는다 */
export function Ld({ data }: { data: object[] }) {
  return data.map((x, i) => <script key={i} type="application/ld+json"
    dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", ...x }).replace(/</g, "\\u003c") }}/>);
}

/** 화면이 놓인 자리: 홈 → 메뉴 → 이 화면 */
export const trail = (home: string, steps: [name: string, url: string][]) => ({
  "@type": "BreadcrumbList",
  itemListElement: [["온에어플래닛", home], ...steps].map(([name, item], i) => ({ "@type": "ListItem", position: i + 1, name, item })),
});

export const listOf = (name: string, rows: { name: string; url: string; note?: string }[]) => ({
  "@type": "ItemList", name, numberOfItems: rows.length,
  itemListElement: rows.map((r, i) => ({ "@type": "ListItem", position: i + 1, name: r.name, url: r.url, ...(r.note ? { description: r.note } : {}) })),
});

/** 한 줄로 줄이고, 길면 말줄임표로 끝낸다 */
export const brief = (text: string, max = 150) => {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length > max ? line.slice(0, max - 1).trimEnd() + "…" : line;
};
