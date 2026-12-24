import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { bySchedule, indexCatalog, initial, type Program } from "./catalog";
import { districtAt } from "./korea";
import { campusesIn, campusesOf, hostsOf, roles, runnerOf, schoolFinder, type School } from "./schools";

const raw = readFileSync("public/support/universities.json", "utf8");
const schools: School[] = JSON.parse(raw);
const programs: Program[] = JSON.parse(readFileSync("public/support/programs.json", "utf8"));
const entries = bySchedule(indexCatalog(programs), "202612241200");
const campuses = campusesOf(schools, entries);
const by = (name: string) => campuses.find(c => c.name === name)!;
const notice = (id: number) => entries.find(p => p.id === id)!;

describe("대학", () => {
  it("모두 지도 위에 있고, 번호가 공고와 겹치지 않으며, 연락처는 사무실 것만 있다", () => {
    expect(schools.length).toBeGreaterThan(180);
    expect(new Set(schools.map(s => s.id)).size).toBe(schools.length);
    expect(new Set(schools.map(s => s.name)).size).toBe(schools.length);
    for (const s of schools) {
      expect(s.id).toBeLessThan(0);
      expect(s.region === "세종" || districtAt(s.region, s.district), s.name).toBeTruthy();
    }
    expect(new Set(schools.map(s => s.region)).size).toBe(17);
    expect(raw).not.toMatch(/@|01[016789]-\d{3,4}-\d{4}/);
  });

  it("이어 둔 전국 공고의 이름이 맞고, 맡은 대학이 모두 나온다", () => {
    for (const role of Object.values(roles)) if (role.notice) expect(notice(role.notice).name).toContain(role.label);
    const hosts = hostsOf(notice(1447), campuses)!;
    expect(hosts.list).toHaveLength(11);
    expect(hosts.list.map(c => c.name)).toEqual(expect.arrayContaining(["한양대학교", "대구대학교", "경상국립대학교"]));
    expect(schools.filter(s => s.runs.includes("campus"))).toHaveLength(13);
    expect(hostsOf(notice(1413), campuses)).toBeUndefined();
  });

  it("수행기관 이름에서 대학을 찾고, 이름이 비슷한 대학과 헷갈리지 않는다", () => {
    const find = schoolFinder(schools), name = (text: string) => find(text)?.name;
    expect(name("DDM 청년창업센터 유니콘 (광운대학교 산학협력단)")).toBe("광운대학교");
    expect(name("국립경국대학교/안동형일자 리사업단")).toBe("경국대학교");
    expect(name("인제대 창업보육센터")).toBe("인제대학교");
    expect(name("KAIST 창업원")).toBe("KAIST");
    expect(name("울산과학기술원 (창업육성팀)")).toBe("울산과학기술원(UNIST)");
    expect(name("홍익대학교 세종캠퍼스 산학협력단, 한국영상대학교 산학협력단")).toBe("홍익대학교 세종캠퍼스");
    expect(name("남서울대학교 산학협력단")).toBe("남서울대학교");
    expect(name("전주시 소재 종합대학교")).toBeUndefined();
    expect(name("(재)대구창조경제혁신센터")).toBeUndefined();
  });

  it("대학이 직접 내는 사업은 하나로 접혀 이어진다", () => {
    expect(by("광운대학교").notices.length).toBeGreaterThan(4);
    expect(runnerOf(notice(1546), campuses)?.name).toBe("경상국립대학교");
    for (const c of campuses) {
      const series = c.notices.flatMap(p => p.series ?? []);
      expect(new Set(series).size, c.name).toBe(series.length);
    }
  });

  it("지역 · 분야 · 검색어로 좁혀지고, 공고에만 있는 조건에서는 쉰다", () => {
    const names = (change: Partial<typeof initial>) => campusesIn(campuses, { ...initial, ...change }).map(c => c.name);
    expect(names({}).length).toBeGreaterThan(180);
    expect(names({ region: "제주" }).sort()).toEqual(["제주관광대학교", "제주국제대학교", "제주대학교", "제주한라대학교"]);
    expect(names({ query: "고려대" })).toEqual(expect.arrayContaining(["고려대학교", "고려대학교 세종캠퍼스"]));
    expect(names({ query: "서울 캠퍼스타운" })).toHaveLength(13);
    expect(names({ topics: [3] })).toContain("숭실대학교");
    for (const change of [{ status: "마감" }, { savedOnly: true }, { region: "전국" }]) expect(names(change)).toEqual([]);
  });
});
