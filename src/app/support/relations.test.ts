import { describe, expect, it } from "vitest";
import data from "../../../public/support/programs.json";
import fitsData from "../../../public/support/fits.json";
import rolesData from "../../../public/support/roles.json";
import { bySchedule, filterCatalog, indexCatalog, initial, type Program } from "./catalog";
import { search, understand } from "./find";
import type { Fits } from "./plan";
import { graphOf, link, orgKey, runnerLine, type Relations } from "./relations";
import { tagGroups } from "./tags";

const fits = fitsData as unknown as Fits, relations = rolesData as unknown as Relations, graph = graphOf(relations);
const entries = bySchedule(link(indexCatalog(data as Program[]), graph, fits), "202612271200");
const ask = (query: string) => {
  const asked = understand(query, entries, graph), found = search(entries, { ...initial, query, region: asked.region, district: asked.district }, [], fits, asked);
  return { asked, hits: found.results.slice(0, found.exact), via: (id: number) => found.notes?.get(id)?.via };
};
const names = (query: string) => ask(query).hits.map(p => p.name);

describe("관계 자료", () => {
  it("모든 사업에 주관기관이 있고, 가리키는 기관이 모두 있다", () => {
    const ids = new Set(relations.orgs.map(o => o.id));
    for (const p of data as Program[]) {
      const role = relations.programs[p.id];
      expect([p.id, ids.has(role?.lead ?? -1)]).toEqual([p.id, true]);
      for (const run of role.runs) expect(ids.has(run.org)).toBe(true);
    }
    expect(new Set(relations.orgs.map(o => orgKey(o.name))).size).toBe(relations.orgs.length);
  });
  it("자료에 없는 새 공고는 아는 기관으로 시작할 때만 잇는다", () => {
    const fresh = { ...data[0], id: 999999, host: "성북구", agency: "한성대학교 산학협력단" } as Program;
    expect(graph.roleOf(fresh).runs.map(r => r.org.name)).toEqual(["한성대학교"]);
    expect(graph.roleOf({ ...fresh, agency: "처음 보는 회사" }).runs).toEqual([]);
  });
});

describe("기관으로 찾기", () => {
  it("이름 · 줄임말 · 영문 · 조사가 붙은 말이 같은 기관을 찾는다", () => {
    expect(names("한양대")).toContain("창업중심대학");
    for (const query of ["한양대학교", "한양대가 운영하는 사업", "한양대 산학협력단"]) expect(names(query)).toEqual(names("한양대"));
    expect(names("카이스트").sort()).toEqual(names("KAIST").sort());
    expect(names("창진원")).toEqual(names("KISED"));
    expect(names("서울 경제진흥원")).toEqual(names("SBA"));
  });
  it("찾은 까닭을 보여 준다", () => {
    const { hits, via } = ask("한양대");
    for (const p of hits) expect(via(p.id)).toMatch(/^(운영|주관) 한양대학교/);
    expect(ask("시제품").via(ask("시제품").hits[0].id)).toBeUndefined();
  });
  it("그곳만 운영하는 사업이 여럿 가운데 하나인 사업보다 먼저다", () => {
    expect(names("씨엔티테크").length).toBeGreaterThan(5);
    // 여럿이 나눠 맡은 사업끼리는 신청 시기가 가까운 쪽이 먼저다
    const shared = ask("광운대").hits.map(p => p.role!.runs.length > 1);
    expect(shared).toEqual([...shared].sort((a, b) => +a - +b));
    expect(new Set(shared).size).toBe(2);
  });
  it("구청 · 시청은 그 지역으로, 지역과 대학을 함께 적으면 그 지역 대학으로", () => {
    expect(names("성북구청")).toEqual(names("성북구"));
    expect(ask("부산 대학").asked.region).toBe("부산");
    for (const p of ask("부산 대학").hits) expect(p.role!.runs.some(r => r.org.type === "대학" && (p.region === "부산" || r.org.region === "부산" || !r.org.region))).toBe(true);
  });
  it("줄임말로 사업을 찾는다", () => {
    for (const [short, full] of [["초창패", "초기창업패키지"], ["청창사", "청년창업사관학교"], ["창도패", "창업도약패키지"], ["창중대", "창업중심대학"]]) expect(names(short)).toEqual(names(full));
    expect(names("예창패").length).toBeGreaterThan(0);
  });
  it("뜻으로 찾던 말은 그대로다", () => {
    const plain = bySchedule(indexCatalog(data as Program[]), "202612271200");
    for (const query of ["서울 시제품", "부산 청년 사무실", "청년", "대출", "특허 출원", "여성", "스마트공장", "혁신", "한국", "디지털", "경진대회"]) {
      const asked = understand(query, plain), before = search(plain, { ...initial, query, region: asked.region, district: asked.district }, [], fits, asked);
      expect([query, ask(query).hits.map(p => p.id)]).toEqual([query, before.results.slice(0, before.exact).map(p => p.id)]);
    }
  });
});

describe("해시태그", () => {
  const live = entries.filter(p => p.status !== "마감"), pick = (...tags: string[]) => filterCatalog(entries, { ...initial, tags }, [], true).results;
  it("한 묶음에만 있고, 모집 중인 사업 거의 모두에 붙는다", () => {
    const all = tagGroups.flatMap(g => g.tags);
    expect(new Set(all).size).toBe(all.length);
    for (const p of entries) for (const tag of p.tags) expect(all).toContain(tag);
    expect(live.filter(p => !p.tags.length).length).toBeLessThan(5);
  });
  it("묶음 안에서는 하나라도, 묶음끼리는 모두", () => {
    expect(pick("시제품", "마케팅").length).toBeGreaterThan(Math.max(pick("시제품").length, pick("마케팅").length));
    for (const p of pick("입주공간", "청년", "대학")) expect(["입주공간", "청년", "대학"].every(tag => p.tags.includes(tag))).toBe(true);
  });
  it("운영하는 곳은 운영사의 유형과 같다", () => {
    for (const p of pick("대학")) expect(p.role!.runs.some(r => r.org.type === "대학")).toBe(true);
  });
  it("등록 전 신청이 불확실하면 예비창업을 붙이지 않는다", () => {
    expect(live.find(p => p.name === "창업중심대학" && p.id === 1447)!.tags).not.toContain("예비창업");
  });
});

it("목록의 운영사 한 줄", () => {
  expect(runnerLine(entries.find(p => p.id === 1447)!)).toBe("운영사 11곳");
  expect(runnerLine(entries.find(p => p.id === 270)!)).toBe("운영 한성대학교");
});
