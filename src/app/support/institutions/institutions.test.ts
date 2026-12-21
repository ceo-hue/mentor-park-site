import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { findInstitution, firstTel, indexOf, localOf, nearby, type Directory } from "./institutions";

const dir = JSON.parse(readFileSync("public/support/institutions.json", "utf8")) as Directory;
const programs = JSON.parse(readFileSync("public/support/programs.json", "utf8")) as
  { host: string; agency: string; region: string; district: string }[];
const ix = indexOf(dir.institutions);

describe("institutions", () => {
  it("has the 795 institutions and 230 local offices", () => {
    expect(dir.institutions).toHaveLength(795);
    expect(dir.local).toHaveLength(230);
  });

  it("finds the institution behind a program's agency name", () => {
    expect(findInstitution("창업진흥원 (지역전략실)", ix)?.name).toMatch(/^창업진흥원/);
    const matched = programs.filter(p => findInstitution(p.agency, ix, p.region) || findInstitution(p.host, ix, p.region)).length;
    expect(matched / programs.length).toBeGreaterThan(.35);
  });

  it("finds the 시·군·구 office for local programs", () => {
    expect(localOf("대구", "서구", dir.local)?.district).toBe("대구 서구");
    const local = programs.filter(p => p.district);
    expect(local.filter(p => localOf(p.region, p.district, dir.local)).length / local.length).toBeGreaterThan(.95);
  });

  it("lists a region's institutions, its 시·군·구 first", () => {
    const list = nearby(dir.institutions, "강원", "강릉시");
    expect(list.length).toBeGreaterThan(20);
    expect(list[0].district).toBe("강릉시");
    expect(nearby(dir.institutions, "", "")).toEqual([]);
    expect(nearby(dir.institutions, "", "", "메이커스페이스").length).toBeGreaterThan(20);
  });

  it("keeps office contacts only", () => {
    const raw = readFileSync("public/support/institutions.json", "utf8");
    expect(raw).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+/);
    expect(raw).not.toMatch(/01[016789]-\d{3,4}-\d{4}/);
    expect(firstTel("031-935-4796 / 기업SOS 1533-1472")).toBe("0319354796");
  });
});
