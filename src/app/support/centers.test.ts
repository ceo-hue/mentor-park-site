import { describe, expect, it } from "vitest";
import data from "../../../public/support/programs.json";
import fitsData from "../../../public/support/fits.json";
import rolesData from "../../../public/support/roles.json";
import { bySchedule, getStatus, indexCatalog, initial, type Program } from "./catalog";
import { search, understand } from "./find";
import { districtAt } from "./korea";
import type { Fits } from "./plan";
import { graphOf, link, type Relations } from "./relations";

const programs = data as Program[], fits = fitsData as unknown as Fits, relations = rolesData as unknown as Relations, graph = graphOf(relations), today = "202612271200";
const entries = bySchedule(link(indexCatalog(programs), graph, fits), today);
const added = programs.filter(p => p.id > 1662), centers = added.filter(p => p.source.startsWith("한국창업보육협회"));
const names = (query: string) => {
  const asked = understand(query, entries, graph), found = search(entries, { ...initial, query, region: asked.region, district: asked.district }, [], fits, asked);
  return found.results.slice(0, found.exact).map(p => p.name);
};

describe("공식 명단으로 더한 센터와 사업", () => {
  it("번호가 이어지고, 저마다 링크 · 출처 · 자격 · 운영사가 있다", () => {
    expect(centers).toHaveLength(45);
    expect(added.map(p => p.id)).toEqual(added.map((_, i) => 1663 + i));
    for (const p of added) {
      expect([p.name, /^https?:\/\/\S+\/\S*/.test(p.url), !!p.source, !!fits[p.id], relations.programs[p.id].runs.length > 0]).toEqual([p.name, true, true, true, true]);
      if (p.district) expect([p.name, !!districtAt(p.region, p.district)]).toEqual([p.name, true]);
    }
    expect(JSON.stringify(added)).not.toMatch(/@|01[016789]-\d{3,4}-\d{4}/);
  });
  it("같은 고장에 같은 센터가 두 번 있지 않다", () => {
    const seen = programs.filter(p => /중장년.*센터|1인 ?창조 ?기업 지원센터/.test(p.name) && p.id > 1662).map(p => `${p.region} ${p.district} ${/중장년/.test(p.name)}`);
    for (const key of new Set(seen)) if (!/수원시|강남구/.test(key)) expect([key, seen.filter(k => k === key).length]).toEqual([key, 1]);
  });
  it("모집 시기를 모르는 센터가 접수 중으로 보이지 않는다", () => {
    for (const p of centers) expect([p.name, getStatus(p, today)]).toEqual([p.name, "일정 확인"]);
    expect(getStatus(programs.find(p => p.name.startsWith("2027년 연세대학교 캠퍼스타운"))!, today)).toBe("접수 중");
  });
  it("운영사와 지역으로 찾아진다", () => {
    expect(names("신한대")).toContain("의정부 1인 창조기업 지원센터");
    expect(names("한서대")).toContain("충남 지역 특화 창업보육센터");
    expect(names("칠곡 중장년")).toContain("칠곡군 중장년 기술창업센터");
    expect(names("의왕 1인 창조기업").length + names("한국교통대").length).toBeGreaterThan(0);
  });
  const runners = (name: string) => { const p = programs.find(p => p.name.startsWith(name))!; return relations.programs[p.id].runs.map(r => relations.orgs.find(o => o.id === r.org)!.name); };
  it("원문으로 확인한 운영사가 이어진다", () => {
    expect(runners("기보벤처캠프")).toEqual(["씨엔티테크", "시리즈벤처스", "다래전략사업화센터", "와이앤아처", "젠엑시스"]);
    expect(runners("당진시 중장년 창업센터")).toEqual(["충남산학융합원"]);
    expect(runners("강남 넥스트허브")).toEqual(["오픈놀"]);
    expect(runners("종로청년창업센터")).toEqual(["성균관대학교"]);
    expect(names("오픈놀")).toContain("강남 넥스트허브");
  });
  it("운영사가 바뀌기 전의 공고에는 지금 운영사를 붙이지 않는다", () => {
    expect(runners("서초구 2025년 1분기 AI 분야")).toEqual([]);
  });
  it("이름이 다른 시설의 운영사를 옮겨 오지 않는다", () => {
    expect(runners("서초창업센터 운영")).toEqual([]);
    expect(runners("서초창업스테이 션운영")).toEqual(["오픈놀"]);
    expect(runners("2026년 제1차 마포비즈플라자 중장년")).toEqual(["홍익대학교"]);
  });
  it("모집이 끝난 사업은 마감으로 보인다", () => {
    for (const name of ["당진시 중장년", "영도 창업오피스", "이노폴리스캠퍼스", "신용보증기금 스타트업 NEST"]) expect([name, getStatus(added.find(p => p.name.startsWith(name))!, today)]).toEqual([name, "마감"]);
  });
});
