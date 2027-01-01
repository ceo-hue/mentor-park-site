/** 공고를 받아 오는 기관. 목록은 이 차례로 나눈다. name은 위의 단추, title은 목록의 제목, by는 맡은 기관 */
export const origins = [
  { id: "kstartup", name: "K-스타트업", title: "K-스타트업", by: "창업진흥원", url: "https://www.k-startup.go.kr/", of: /^K-Startup/ },
  { id: "mss", name: "중기부", title: "중소벤처기업부", by: "", url: "https://www.mss.go.kr/", of: /통합공고|중기부 공고/ },
  { id: "sbiz24", name: "소상공인24", title: "소상공인24", by: "소상공인시장진흥공단", url: "https://www.sbiz24.kr/", of: /^소상공인24/ },
  { id: "fanfan", name: "판판대로", title: "판판대로", by: "한국중소벤처기업유통원", url: "https://fanfandaero.kr/", of: /^판판대로/ },
  { id: "kocca", name: "콘텐츠진흥원", title: "한국콘텐츠진흥원", by: "", url: "https://www.kocca.kr/", of: /^한국콘텐츠진흥원/ },
  { id: "msit", name: "과기정통부", title: "과학기술정보통신부", by: "", url: "https://www.msit.go.kr/", of: /^과학기술정보통신부/ },
] as const;
export type Origin = (typeof origins)[number]["id"] | "other";
export const order: Origin[] = [...origins.map(o => o.id), "other"];

export const originOf = (source: string): Origin => origins.find(o => o.of.test(source))?.id ?? "other";
export const originInfo = (id: Origin) => origins.find(o => o.id === id);
export const originTitle = (id: Origin) => originInfo(id)?.title ?? "그 외 기관";

/** 기관별로 모은다. 한 기관 안에서는 들어온 차례(마감 순이나 가까운 순)를 지킨다 */
export function byOrigin<T extends { origin: Origin }>(rows: T[]) {
  const counts = new Map<Origin, number>();
  for (const r of rows) counts.set(r.origin, (counts.get(r.origin) ?? 0) + 1);
  // 건수도 같은 차례로 둔다
  return { sorted: [...rows].sort((a, b) => order.indexOf(a.origin) - order.indexOf(b.origin)), counts: new Map([...counts].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]))) };
}

/** 기관마다 앞의 몇 건만(기관별로 다르게 줄 수 있다). 펼친 공고(keep)는 뒤에 있어도 넣는다 */
export function headsOf<T extends { origin: Origin; item: { id: string } }>(sorted: T[], each: number | ((id: Origin) => number), keep?: string) {
  const seen = new Map<Origin, number>();
  return sorted.filter(r => {
    const n = (seen.get(r.origin) ?? 0) + 1;
    seen.set(r.origin, n);
    return n <= (typeof each === "number" ? each : each(r.origin)) || r.item.id === keep;
  });
}

/** 그 기관에 어떤 공고가 많은지: 많은 순서로 셋 */
export function kindsOf(rows: { label: string }[]) {
  const n = new Map<string, number>();
  for (const r of rows) n.set(r.label, (n.get(r.label) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([label]) => label);
}
