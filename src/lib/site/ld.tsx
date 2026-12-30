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

export const listOf = (name: string, rows: { name: string; url: string }[]) => ({
  "@type": "ItemList", name, numberOfItems: rows.length,
  itemListElement: rows.map((r, i) => ({ "@type": "ListItem", position: i + 1, name: r.name, url: r.url })),
});

/** 한 줄로 줄이고, 길면 말줄임표로 끝낸다 */
export const brief = (text: string, max = 150) => {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length > max ? line.slice(0, max - 1).trimEnd() + "…" : line;
};
