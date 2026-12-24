import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { bySchedule, filterCatalog, foldSeries, historyOf, indexCatalog, initial, yearOf, type Program } from "./catalog";
import { districtAt } from "./korea";

const programs: Program[] = JSON.parse(readFileSync("public/support/programs.json", "utf8"));
const entries = bySchedule(indexCatalog(programs), "202612241200");
const by = (id: number) => entries.find(p => p.id === id)!;
const list = (change: Partial<typeof initial> = {}, saved: number[] = []) => filterCatalog(entries, { ...initial, ...change }, saved).results;

describe("사업 이력", () => {
  it("묶음마다 공고가 둘 이상이고 같은 지역이다", () => {
    const groups = new Map<number, Program[]>();
    for (const p of programs) if (p.series) groups.set(p.series, [...groups.get(p.series) ?? [], p]);
    expect(groups.size).toBeGreaterThan(150);
    for (const [id, group] of groups) {
      expect(group.length, String(id)).toBeGreaterThan(1);
      expect(new Set(group.map(p => p.region)).size, String(id)).toBe(1);
    }
  });

  it("목록에는 한 사업이 한 번, 지금 신청할 수 있거나 가장 새 공고로 나온다", () => {
    const shown = list();
    const series = shown.flatMap(p => p.series ?? []);
    expect(new Set(series).size).toBe(series.length);
    expect(shown.filter(p => [62, 995, 1178, 1634].includes(p.id)).map(p => p.id)).toEqual([1634]);
    // 2026 통합공고가 예고한 '25.11월 모집은 2025.11.26 본 공고와 같은 모집이다
    expect(historyOf(by(1634), entries).map(yearOf)).toEqual([2027, 2025, 2024]);
    expect(foldSeries([by(1219), by(734), by(1300)]).map(p => p.id)).toEqual([734]);
  });

  it("끝난 사업은 마감을 고르거나 관심사업일 때만 나오고, 다시 하는 사업은 지난 사업에 없다", () => {
    expect(list().some(p => p.status === "마감")).toBe(false);
    const past = list({ status: "마감" });
    expect(past.every(p => p.status === "마감")).toBe(true);
    expect(past.some(p => [62, 995, 1178].includes(p.id))).toBe(false);
    expect(list({ savedOnly: true }, [1178]).map(p => p.id)).toEqual([1178]);
    const count = new Set(programs.map(p => p.series ?? -p.id)).size;
    expect(list().length + past.length).toBe(count);
  });
});

describe("운영기관의 자리", () => {
  it("모두 지도 위에 있고, 시·군·구 사업은 제 고장에 그대로 둔다", () => {
    for (const p of programs) {
      if (p.district) expect(p.seat, String(p.id)).toBeUndefined();
      else if (p.seat) expect(p.seat[0] === "세종" || districtAt(p.seat[0], p.seat[1]), `${p.id} ${p.seat}`).toBeDefined();
      else expect(p.region, String(p.id)).toBe("전국");
      if (p.seat && p.region !== "전국") expect(p.region.split(" · "), String(p.id)).toContain(p.seat[0]);
    }
  });
  it("전국 사업은 본사에 놓인다", () => {
    expect([1419, 475, 1459, 1428, 1452].map(id => by(id).seat!.slice(0, 2).join(" ")))
      .toEqual(["세종 세종시", "대전 유성구", "경남 진주시", "서울 종로구", "서울 강남구"]);
  });
});
