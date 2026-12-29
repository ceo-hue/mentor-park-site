import { describe, expect, it } from "vitest";
import { byDistance, distance, districtsOf, fit, lngLat, regions, spotAt, spotOf } from "./near";

const me = { region: "경기", district: "광명시" };
describe("내 위치에서의 거리", () => {
  it("시·군·구 가운데끼리의 직선 거리를 킬로미터로 센다", () => {
    expect(distance(me, { region: "경기", district: "안양시" })).toBeCloseTo(7.4, 0);
    // 서울 중구와 부산 중구: 실제 직선 거리 약 320km
    expect(distance({ region: "서울", district: "중구" }, { region: "부산", district: "중구" })).toBeGreaterThan(305);
    expect(distance({ region: "서울", district: "중구" }, { region: "부산", district: "중구" })).toBeLessThan(335);
  });
  it("시·도만 아는 곳에는 거리를 말하지 않는다", () => {
    expect(distance(me, { region: "강원", district: "" })).toBeUndefined();
  });
  it("고를 수 있는 모든 위치에 지도의 자리가 있다", () => {
    for (const region of regions) {
      const list = districtsOf(region);
      if (region === "세종") expect(spotOf({ region, district: "" })).toBeTruthy();
      else expect(list.length).toBeGreaterThan(0);
      for (const district of list) expect(spotOf({ region, district }), region + district).toBeTruthy();
    }
  });
  it("내 지역, 20km 안, 전국, 더 먼 곳의 차례로 놓는다", () => {
    const row = (id: string, areas: string[], district = "") => ({ id, areas, district });
    const sorted = byDistance([row("부산", ["부산"], "중구"), row("전국", ["전국"]), row("안양", ["경기"], "안양시"), row("강원", ["강원"]),
      row("경기 전체", ["경기"]), row("광명", ["경기"], "광명시"), row("두 곳", ["서울", "경기"]), row("여주", ["경기"], "여주시")], me);
    expect(sorted.map(r => r.id)).toEqual(["경기 전체", "광명", "두 곳", "안양", "전국", "여주", "강원", "부산"]);
    expect(sorted.find(r => r.id === "광명")!.km).toBeUndefined();
    expect(sorted.find(r => r.id === "강원")!.km).toBeUndefined();
  });
  it("지도의 자리와 경도, 위도가 서로 맞는다", () => {
    const gwangmyeong = lngLat(spotOf(me)!);
    expect(gwangmyeong.lat).toBeCloseTo(37.45, 1);
    expect(gwangmyeong.lng).toBeCloseTo(126.86, 1);
    expect(spotAt(gwangmyeong.lng, gwangmyeong.lat).x).toBeCloseTo(spotOf(me)!.x, 6);
  });
  it("목록이 접히는 순간처럼 높이가 없어도 자리를 계산한다", () => {
    const from = spotOf(me)!;
    for (const h of [317, 138, 30, 0, -78]) for (const to of [undefined, spotOf({ region: "전북", district: "정읍시" })]) {
      const v = fit(from, to, 360, h);
      expect(v.s).toBeGreaterThan(0);
      expect(Number.isFinite(v.x + v.y + v.s)).toBe(true);
    }
  });
});
