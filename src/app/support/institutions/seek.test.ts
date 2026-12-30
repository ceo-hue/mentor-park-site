import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { areaAt, districtAt, heartOf } from "../korea";
import type { Directory } from "./institutions";
import { orgsIn, placeOf, seekOrgs, seekSpots } from "./seek";

const { institutions } = JSON.parse(readFileSync("public/support/institutions.json", "utf8")) as Directory;
const labels = (q: string) => seekSpots(q).map(s => s.label);

describe("지도에서 찾기", () => {
  it("시·도와 시·군·구를 이름으로 찾는다", () => {
    expect(labels("광명")[0]).toBe("경기 광명시");
    expect(labels("광주").slice(0, 2)).toEqual(["광주", "경기 광주시"]);
    expect(labels("경기 광명")).toEqual(["경기 광명시"]);
    expect(labels("중구").length).toBeGreaterThan(4);
    expect(labels("세종")).toEqual(["세종"]);
    expect(labels("판교역")).toEqual([]);
  });
  it("기관을 이름과 종류로 찾는다", () => {
    expect(seekOrgs(institutions, "경기창조경제혁신센터")[0].name).toBe("경기창조경제혁신센터");
    expect(seekOrgs(institutions, "강원 테크노파크")[0].name).toBe("강원테크노파크");
    expect(seekOrgs(institutions, "창업보육센터").length).toBeGreaterThan(100);
    expect(seekOrgs(institutions, "가")).toEqual([]);
  });
  it("주소에서 시·군·구를 읽는다", () => {
    const at = (name: string) => placeOf(institutions.find(i => i.name.startsWith(name))!);
    expect(at("평택산업진흥원")).toEqual({ region: "경기", district: "평택시" });
    expect(at("창업진흥원")).toEqual({ region: "세종", district: "" });
    const known = institutions.filter(placeOf);
    expect(known.length).toBeGreaterThan(700);
    // 자료의 시·도와 어긋나지 않는다
    for (const i of known) if (i.region !== "전국") expect(placeOf(i)!.region, i.name).toBe(i.region);
    expect(orgsIn(institutions, { region: "경기", district: "광명시" }).length).toBeGreaterThan(0);
  });
  it("핀은 그 시·군·구의 땅 위에 선다", () => {
    const places = new Map(institutions.flatMap(i => { const p = placeOf(i); return p ? [[p.region + "|" + p.district, p] as const] : []; }));
    const off: string[] = [];
    for (const [key, { region, district }] of places) {
      const spot = heartOf(region, district)!, at = areaAt(spot.x, spot.y);
      if (at?.region !== region || at.district && at.district !== district) off.push(key);
    }
    expect(off).toEqual([]);
    const ansan = districtAt("경기", "안산시")!;
    expect(areaAt(ansan.x, ansan.y)?.district).toBe("안산시");
  });
});
