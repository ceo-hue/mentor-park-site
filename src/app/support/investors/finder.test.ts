import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fromParams, initial, matches, money, order, searchText, sinceOf, type Data, type Filters, type Firm } from "./finder";

const vc = (over: Partial<NonNullable<Firm["vc"]>> = {}) => ({
  type: "벤처투자회사", live: 2, total: 3, liveSize: 300, latest: "2025-03",
  early: false, local: false, women: false, recent: [], ...over,
});
const firms: Firm[] = [
  { id: 1, name: "바이오랩", kinds: ["ac"], region: "대전", fields: ["바이오·헬스"], early: true },
  { id: 2, name: "모두투자", kinds: ["vc"], fields: ["전분야"], early: false, vc: vc({ latest: "2021-01", liveSize: 900 }) },
  { id: 3, name: "에이아이 파트너스", kinds: ["tips", "ac", "vc"], region: "서울", fields: ["AI·소프트웨어"], early: true,
    vc: vc({ early: true, local: true }) },
];
const since = sinceOf("2026-12-15");
const run = (change: Partial<Filters>) => {
  const filters = { ...initial, ...change };
  return order(firms.filter(f => matches(f, filters, since, searchText(f))), filters, since).map(f => f.id);
};

describe("investor finder", () => {
  it("counts funds from the two years before the data date as recent", () => {
    expect(since).toBe("2024-12");
    expect(run({ recent: true })).toEqual([3]);
  });

  it("keeps all-field investors when a field is chosen, after exact matches", () => {
    expect(run({ field: "바이오·헬스" })).toEqual([1, 2]);
  });

  it("drops investors without a region once a region is chosen", () => {
    expect(run({ region: "서울" })).toEqual([3]);
  });

  it("searches names without caring about spaces", () => {
    expect(run({ query: "에이아이파트" })).toEqual([3]);
  });

  it("filters by kind and fund focus", () => {
    expect(run({ kind: "ac" })).toEqual([3, 1]);
    expect(run({ local: true })).toEqual([3]);
    expect(run({ early: true, kind: "vc" })).toEqual([3]);
  });

  it("sorts by fund size with non-VCs last", () => {
    expect(run({ sort: "운용 규모순" })).toEqual([2, 3, 1]);
  });

  it("reads only known values from links", () => {
    expect(fromParams("?region=부산&field=바이오·헬스&kind=vc")).toMatchObject({ region: "부산", field: "바이오·헬스", kind: "vc" });
    expect(fromParams("?region=Atlantis&kind=bank")).toBeNull();
  });

  it("writes amounts in 억원", () => {
    expect(money(0)).toBe("1억원 미만");
    expect(money(4055)).toBe("4,055억원");
  });
});

describe("published investor data", () => {
  const data: Data = JSON.parse(readFileSync("public/support/investors.json", "utf8"));

  it("has hundreds of firms with unique ids", () => {
    expect(data.firms.length).toBeGreaterThan(800);
    expect(new Set(data.firms.map(f => f.id)).size).toBe(data.firms.length);
  });

  it("carries no personal contacts", () => {
    const text = JSON.stringify(data);
    expect(text).not.toMatch(/@[\w-]+\.[a-z]{2,}/i);
    expect(text).not.toMatch(/\b0\d{1,2}-\d{3,4}-\d{4}\b/);
    for (const firm of data.firms) expect(Object.keys(firm)).not.toContain("ceo");
  });

  it("links homepages only over http(s)", () => {
    for (const firm of data.firms) if (firm.home) expect(firm.home).toMatch(/^https?:\/\//);
  });
});
