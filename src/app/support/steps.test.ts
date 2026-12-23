import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { bySchedule, filterCatalog, indexCatalog, initial, type Program } from "./catalog";
import { backersHref, backersOf, coreOf, isLocal, operatorsOf, steps } from "./steps";
import { fromParams, matches, regions, searchText, type Data } from "./investors/finder";

const programs: Program[] = JSON.parse(readFileSync("public/support/programs.json", "utf8"));
const catalog = indexCatalog(programs);
const at = (minute: string, step: number, local = false, more = {}) =>
  filterCatalog(bySchedule(catalog, minute), { ...initial, step, local, ...more }, []).results;
const roads = steps.flatMap(s => (s.local ? [false, true] : [false]).map(local => [s.name.join(" "), s, local] as const));

describe("창업 내비게이션", () => {
  it.each(roads)("%s: 핵심 사업이 모두 자료에 있고 연말과 새해에 맨 앞에 나온다", (_, step, local) => {
    const core = coreOf(step, local);
    expect(core.filter(id => !programs.some(p => p.id === id))).toEqual([]);
    for (const now of ["202612231200", "202701021000"]) {
      const found = at(now, step.id, local);
      const open = core.filter(id => found.some(p => p.id === id));
      expect(open.length).toBeGreaterThanOrEqual(2);
      expect(found.slice(0, open.length).map(p => p.id)).toEqual(open);
      expect(found.some(p => p.status === "마감")).toBe(false);
    }
  });

  it("등록 전 단계에는 예비창업자가 신청할 수 있는 사업만 있다", () => {
    for (const id of [1, 2, 3]) expect(at("202701021000", id).filter(p => !p.stage.includes("예비")).map(p => p.name)).toEqual([]);
  });

  it("등록 후 핵심 사업에는 예비창업자 전용이 없다", () => {
    for (const s of steps.filter(s => s.id > 4))
      expect(s.core.filter(id => !/초기|도약/.test(programs.find(p => p.id === id)!.stage))).toEqual([]);
  });

  it("기술창업과 소상공인 길이 섞이지 않는다", () => {
    for (const s of steps.filter(s => s.local)) {
      expect(at("202701021000", s.id).some(isLocal)).toBe(false);
      expect(at("202701021000", s.id, true).length).toBeGreaterThan(10);
    }
  });

  it("투자사 링크가 적힌 수만큼 찾아 준다", () => {
    const { firms }: Data = JSON.parse(readFileSync("public/support/investors.json", "utf8"));
    const found = (href: string) => {
      const filters = fromParams(href.split("?")[1])!;
      return firms.filter(f => matches(f, filters, "9999", searchText(f))).length;
    };
    for (const [, step, local] of roads) {
      const backers = backersOf(step, local);
      expect(!!backers).toBe(step.id > 4);
      if (!backers) continue;
      expect(found(backersHref(backers, ""))).toBe(backers.count);
      if (backers.regional) for (const region of regions.filter(r => r === "서울" || r === "경기" || r === "부산"))
        expect(found(backersHref(backers, region))).toBeGreaterThan(0);
    }
  });

  it("운영사가 먼저 투자하는 사업은 그 운영사로 잇는다", () => {
    const label = (id: number) => operatorsOf(programs.find(p => p.id === id)!.name)?.label;
    expect([1478, 1422, 185].map(label)).toEqual(Array(3).fill("TIPS 운영사"));
    expect([479, 509, 1640].map(label)).toEqual(Array(3).fill("LIPS 운영사"));
    expect([1421, 1423, 1467, 1419].map(label)).toEqual(Array(4).fill(undefined));
  });

  it("지역을 고르면 단계 안에서 그 지역과 전국만 남는다", () => {
    const found = at("202701021000", 4, false, { region: "경기" });
    expect(found.length).toBeGreaterThan(5);
    expect(found.every(p => ["경기", "전국"].includes(p.region))).toBe(true);
  });
});
