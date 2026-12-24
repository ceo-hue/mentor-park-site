import { describe, expect, it } from "vitest";
import programs from "../../../public/support/programs.json";
import data from "./korea.json";
import { districtAt, districtBounds, regionAt, regionBounds, regionNames } from "./korea";
import { regionsOf, type Program } from "./catalog";

const list = programs as Program[];

describe("지원사업 지도", () => {
  it("공고의 모든 지역이 지도에 있다", () => {
    const missing = new Set(list.flatMap(regionsOf).filter(r => r !== "전국" && !regionAt(r)));
    expect([...missing]).toEqual([]);
  });
  it("공고의 모든 시·군·구가 제 지역 안에 놓인다", () => {
    const missing = new Set<string>();
    for (const p of list) {
      const region = regionsOf(p)[0];
      if (p.district && region !== "전국" && !districtAt(region, p.district)) missing.add(`${region} ${p.district}`);
    }
    expect([...missing]).toEqual([]);
  });
  it("지역마다 다가갈 범위가 있고, 서울은 경기보다 좁다", () => {
    const width = (r: string) => { const b = regionBounds(r); return b.right - b.left; };
    for (const r of regionNames) expect(width(r), r).toBeGreaterThan(0);
    expect(width("서울")).toBeLessThan(width("경기"));
    expect(districtBounds("경남", "진주시")).toBeDefined();
  });
  it("군위군은 대구이고, 울릉군에는 독도가 있다", () => {
    expect(data.areas.find(a => a.d === "군위군")?.r).toBe("대구");
    const ulleung = districtAt("경북", "울릉군")!;
    const arcs = data.areas.find(a => a.d === "울릉군")!.rings.flat().map(i => data.arcs[i < 0 ? ~i : i][0] / 10000);
    expect(Math.max(...arcs)).toBeGreaterThan(ulleung.x + .2);
  });
});
