import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { bySchedule, filterCatalog, indexCatalog, initial, intentFilters, regionsOf, type Program } from "./catalog";
import { search, understand } from "./find";
import { fill, type Fits } from "./plan";

const programs: Program[] = JSON.parse(readFileSync("public/support/programs.json", "utf8"));
const fits: Fits = JSON.parse(readFileSync("public/support/fits.json", "utf8"));
const entries = bySchedule(indexCatalog(programs), "202612241200");
/** 화면과 같은 순서로: 말을 읽고, 적은 지역은 고른 지역으로 */
function ask(query: string, changes: Partial<typeof initial> = {}) {
  const asked = understand(query, entries), place = asked.region || asked.district ? { region: asked.region, district: asked.district } : {};
  const found = search(entries, { ...initial, query, ...changes, ...place }, [], fits, asked);
  return { ...found, asked, hits: found.results.slice(0, found.exact), names: found.results.slice(0, found.exact).map(p => p.name) };
}

describe("search", () => {
  it("does not match letters inside other words", () => {
    expect(ask("용인").hits.every(p => p.region === "경기")).toBe(true);
    expect(ask("광주").hits.every(p => regionsOf(p).includes("광주"))).toBe(true);
    expect(ask("IP").names.slice(0, 5).every(n => /IP|지식재산/.test(n))).toBe(true);
    expect(ask("AI").names.slice(0, 5).every(n => /AI/.test(n))).toBe(true);
  });
  it("puts a program first when its name is typed", () => {
    for (const name of ["초기창업패키지", "창업도약패키지", "창업중심대학", "청년창업사관학교"]) expect(ask(name).names[0]).toBe(name);
    expect(ask("창업 중심 대학").names[0]).toBe("창업중심대학");
    expect(ask("tips").names).toEqual(expect.arrayContaining(["팁스(TIPS)", "글로벌 팁스"]));
    expect(ask("립스").names[0]).toMatch(/LIPS/);
  });
  it("reads everyday words as what the founder needs", () => {
    expect(ask("사무실이 필요해요").asked.read).toEqual(["보육센터 · 입주 공간"]);
    expect(ask("시제품제작비").results.map(p => p.id)).toEqual(ask("시제품").results.map(p => p.id));
    expect(ask("용인 목업").asked).toMatchObject({ region: "경기", district: "용인시", read: ["경기 용인시", "시제품 · MVP"], rest: "목업" });
    for (const word of ["사무실", "돈", "대출", "앱 개발", "특허 출원", "인건비", "홍보"]) expect(ask(word).exact, word).toBeGreaterThan(5);
    expect(ask("ㅁㄴㅇ").results).toHaveLength(0);
  });
  it("leaves out programs that do not take unregistered founders", () => {
    const { hits, asked } = ask("예비창업자 지원금");
    expect(asked.ages).toEqual([0]);
    expect(hits.length).toBeGreaterThan(30);
    expect(hits.some(p => fits[p.id]?.reg === "after")).toBe(false);
  });
  it("keeps programs for certain people behind unless asked", () => {
    expect(ask("창업 지원금").hits.slice(0, 5).some(p => fits[p.id]?.who?.some(w => w !== "youth"))).toBe(false);
    expect(ask("여성").hits.every(p => fits[p.id]?.who?.includes("women") || /여성/.test(p.name + p.benefit))).toBe(true);
    const packages = fill(entries.filter(p => p.status !== "마감"), fits, "fund", { age: 0, have: [] }).list.slice(0, 5);
    expect(packages.some(p => fits[p.id]?.who?.some(w => ["foreigner", "student"].includes(w)))).toBe(false);
  });
  it("shows similar programs apart from exact ones", () => {
    const { exact, results } = ask("반려동물 급식기 시제품");
    expect(exact).toBe(0);
    expect(results[0].name).toMatch(/반려동물/);
  });
  it("puts the chosen place first and nationwide programs after", () => {
    const { hits } = ask("부산 투자"), last = hits.findLastIndex(p => p.region === "부산");
    expect(hits[0].region).toBe("부산");
    expect(hits.every(p => ["부산", "전국"].includes(p.region))).toBe(true);
    expect(last).toBeGreaterThan(5);
    expect(ask("시제품", { region: "전북", includeWider: false }).hits.every(p => p.region === "전북")).toBe(true);
  });
  it("finds with any AI keyword inside the chosen conditions", () => {
    const filters = intentFilters({ region: "부산", district: "", stage: "", status: "", topic: "", keywords: ["시제품", "목업"] }, entries);
    const { results, exact } = search(entries, filters, [], fits);
    expect(exact).toBeGreaterThan(5);
    expect(results.slice(0, exact).every(p => fits[p.id]?.c?.includes("proto") || fits[p.id]?.d?.includes("proto") || /시제품|목업/.test(p.name + p.benefit))).toBe(true);
  });
  it("starts with the chosen city, then its province, then nationwide", () => {
    const { results } = search(entries, { ...initial, region: "경북", district: "안동시" }, [], fits), order = results.map(p => p.district === "안동시" ? 0 : p.region === "전국" ? 2 : 1);
    expect(order[0]).toBe(0);
    expect(order).toEqual([...order].sort());
  });
  it("lists the chosen province before nationwide programs, field by field", () => {
    for (const topics of [[], [4]]) {
      const { results } = search(entries, { ...initial, region: "전남", topics }, [], fits), order = results.map(p => p.region === "전국");
      expect(order[0]).toBe(false);
      expect(order.at(-1)).toBe(true);
      expect(order).toEqual([...order].sort((a, b) => Number(a) - Number(b)));
    }
  });
  it("still shows everything when nothing is typed", () => {
    expect(search(entries, initial, [], fits).results.length).toBe(filterCatalog(entries, initial, []).results.length);
  });
});
