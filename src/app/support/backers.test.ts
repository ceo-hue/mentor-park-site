import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Program } from "./catalog";
import { accelerators, backersHref, backersOf, lips, operatorsOf, tips, ventures } from "./backers";
import { ages } from "./plan";
import { fromParams, matches, searchText, type Data } from "./investors/finder";

const programs: Program[] = JSON.parse(readFileSync("public/support/programs.json", "utf8"));

describe("투자사 잇기", () => {
  it("투자사 링크가 적힌 수만큼 찾아 준다", () => {
    const { firms }: Data = JSON.parse(readFileSync("public/support/investors.json", "utf8"));
    const found = (href: string) => {
      const filters = fromParams(href.split("?")[1])!;
      return firms.filter(f => matches(f, filters, "9999", searchText(f))).length;
    };
    for (const backers of [accelerators, tips, lips, ventures]) {
      expect(found(backersHref(backers, ""))).toBe(backers.count);
      if (backers.regional) for (const region of ["서울", "경기", "부산"]) expect(found(backersHref(backers, region))).toBeGreaterThan(0);
    }
    expect([...ages.keys()].map(backersOf)).toEqual([accelerators, accelerators, tips, ventures, ventures]);
  });

  it("운영사가 먼저 투자하는 사업은 그 운영사로 잇는다", () => {
    const label = (id: number) => operatorsOf(programs.find(p => p.id === id)!.name)?.label;
    expect([1478, 1422, 185].map(label)).toEqual(Array(3).fill("TIPS 운영사"));
    expect([479, 509, 1640].map(label)).toEqual(Array(3).fill("LIPS 운영사"));
    expect([1421, 1423, 1467, 1419].map(label)).toEqual(Array(4).fill(undefined));
  });
});
