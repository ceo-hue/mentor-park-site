import { describe, expect, it, vi } from "vitest";
import programs from "../../../public/support/programs.json";
import data from "./korea.json";
import { createKorea, districtAt, districtBounds, districtsIn, regionAt, regionBounds, regionNames } from "./korea";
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
  it("사업이 없는 시·군·구까지 모두 이름표 자리가 있다", () => {
    const all = regionNames.flatMap(r => districtsIn(r).map(d => ({ r, d })));
    expect(all.filter(({ r, d }) => !d || !districtAt(r, d))).toEqual([]);
    expect(all.length).toBeGreaterThan(225);
    expect(districtsIn("충남")).toEqual(expect.arrayContaining(["계룡시", "금산군", "서산시"]));
    expect(districtsIn("인천")).toEqual(expect.arrayContaining(["서해구", "검단구"]));
    expect(districtsIn("인천")).not.toContain("서구");
    expect(districtsIn("세종")).toEqual([]);
  });
  it("별이 몰린 곳은 빛무리가 옅고, 다가가면 서로 떨어진다", () => {
    const context = { createRadialGradient: () => ({ addColorStop() {} }), fillRect() {}, beginPath() {}, arc() {}, fill() {} };
    vi.stubGlobal("document", { createElement: () => ({ getContext: () => context }) });
    const seat = ["대전", "유성구", "한 기관"];
    const korea = createKorea([...Array.from({ length: 20 }, (_, id) => ({ id, links: [0], region: "전국", district: "", seat })), { id: 99, links: [0], region: "제주", district: "" }]);
    const ids = new Set(korea.stars.map(s => s.id)), calm = (zoom: number) =>
      korea.crowding(korea.lens(500, 450, 300, { yaw: 0, pitch: .34, x: 0, y: 0, zoom }), ids, 300, zoom);
    expect(calm(1)[5]).toBeLessThan(.25);
    expect(calm(1)[20]).toBe(1);
    expect(calm(14)[5]).toBeGreaterThan(calm(1)[5] * 2);
    vi.unstubAllGlobals();
  });
  it("군위군은 대구이고, 울릉군에는 독도가 있다", () => {
    expect(data.areas.find(a => a.d === "군위군")?.r).toBe("대구");
    const ulleung = districtAt("경북", "울릉군")!;
    const arcs = data.areas.find(a => a.d === "울릉군")!.rings.flat().map(i => data.arcs[i < 0 ? ~i : i][0] / 10000);
    expect(Math.max(...arcs)).toBeGreaterThan(ulleung.x + .2);
  });
});
