import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { bySchedule, filterCatalog, foldSeries, indexCatalog, initial, type Program } from "./catalog";
import { ages, blank, cellIds, cellOf, cells, fill, gate, labels, readPlan, tally, type Cell, type Fits, type Plan } from "./plan";

const programs: Program[] = JSON.parse(readFileSync("public/support/programs.json", "utf8"));
const fits: Fits = JSON.parse(readFileSync("public/support/fits.json", "utf8"));
const entries = bySchedule(indexCatalog(programs), "202612241200");
const inRegion = (region: string) => filterCatalog(entries, { ...initial, region }, [], true).results;
const find = (cell: Cell, plan: Plan = blank, region = "") => fill(inRegion(region), fits, cell, plan, region);

describe("사업계획서", () => {
  it("모집이 끝나지 않은 사업에는 모두 자격 정보가 있고, 쓰는 낱말에 모두 이름이 있다", () => {
    expect(entries.filter(p => p.status !== "마감" && !fits[p.id]).map(p => p.id)).toEqual([]);
    expect(Object.keys(fits).filter(id => !programs.some(p => String(p.id) === id))).toEqual([]);
    for (const [id, fit] of Object.entries(fits)) if (!fit.x) {
      for (const key of ["who", "field", "needs"] as const) expect((fit[key] ?? []).filter(w => !labels[key][w]), id).toEqual([]);
      expect([...fit.c ?? [], ...fit.d ?? []].filter(c => !cellIds.includes(c)), id).toEqual([]);
      expect((fit.c ?? []).filter(c => fit.d?.includes(c)), id).toEqual([]);
    }
  });

  it("칸에 적힌 수만큼 나온다", () => {
    for (const region of ["", "경기"]) for (const age of ages.keys()) {
      const plan = { age, have: [] }, counts = tally(inRegion(region), fits, plan);
      for (const cell of cellIds) expect(foldSeries(find(cell, plan, region).list).length, cell).toBe(counts[cell]);
    }
  });

  it("등록 전에는 등록해야 신청하는 사업이, 등록 후에는 등록 전에만 신청하는 사업이 없다", () => {
    for (const cell of cellIds) {
      expect(find(cell).list.filter(p => fits[p.id].reg === "after")).toEqual([]);
      expect(find(cell, { age: 1, have: [] }).list.filter(p => fits[p.id].reg === "before")).toEqual([]);
      expect(find(cell).list.some(p => p.status === "마감" || fits[p.id].x)).toBe(false);
    }
    expect(find("sales", { age: 2, have: [] }).list.length).toBeGreaterThan(find("sales").list.length);
  });

  it("칸마다 그 칸이 목적인 사업이 앞에 온다", () => {
    const top = (cell: Cell, age = 0) => find(cell, { age, have: [] }).list.slice(0, 6).map(p => p.id);
    expect(top("proto")).toContain(1451);
    expect(top("problem")).toContain(21);
    expect(top("ip")).toEqual(expect.arrayContaining([1452, 1453]));
    for (const cell of cellIds) for (const age of [0, 2]) {
      const [first] = find(cell, { age, have: [] }).list;
      if (first && find(cell, { age, have: [] }).list.some(p => fits[p.id].c?.includes(cell))) expect(fits[first.id].c, cell).toContain(cell);
    }
  });

  it("준비한 칸은 공고의 조건에서 빠지고, 사업 수는 그대로다", () => {
    const need = entries.find(p => p.status !== "마감" && fits[p.id].needs?.includes("proto") && fits[p.id].reg !== "before" && !fits[p.id].from && !fits[p.id].x)!;
    expect(gate(need, fits[need.id], { age: 1, have: [] })).toContain("시제품");
    expect(gate(need, fits[need.id], { age: 1, have: ["proto"] })).not.toContain("시제품");
    expect(tally(entries, fits, { age: 1, have: [...cellIds] })).toEqual(tally(entries, fits, { age: 1, have: [] }));
  });

  it("아직 읽지 않은 새 공고는 이름으로 칸을 찾고, 신청 자격을 확인하게 한다", () => {
    const [sample] = entries.filter(p => p.status === "접수 중");
    const fresh = { ...sample, id: 9_000_000, name: "2027년 시제품 제작 지원", stage: "" };
    const { list, notes } = fill([fresh, ...entries], fits, "proto", blank);
    expect(list).toContain(fresh);
    expect(notes.get(9_000_000)!.check).toEqual(["신청 자격"]);
  });

  it("저장한 값이 이상하면 그 칸만 버린다", () => {
    expect(readPlan({ age: 9, have: ["proto", 3, "x"] })).toEqual({ age: 0, have: ["proto"] });
    expect(readPlan("x")).toEqual(blank);
    expect(cellOf("x")).toBeUndefined();
    expect(cells.proto.label).toBe("시제품 · MVP");
  });
});
