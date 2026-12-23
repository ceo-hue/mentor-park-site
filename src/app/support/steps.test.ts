import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { bySchedule, filterCatalog, indexCatalog, initial, type Program } from "./catalog";
import { coreOf, isLocal, steps } from "./steps";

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

  it("지역을 고르면 단계 안에서 그 지역과 전국만 남는다", () => {
    const found = at("202701021000", 4, false, { region: "경기" });
    expect(found.length).toBeGreaterThan(5);
    expect(found.every(p => ["경기", "전국"].includes(p.region))).toBe(true);
  });
});
