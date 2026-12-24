import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { bySchedule, filterCatalog, indexCatalog, initial, type Program } from "./catalog";
import { fields, focusOf, guide, hereOf, holds, people, proofs, questions, reactions, readPlace, type Fits, type Place } from "./compass";

const programs: Program[] = JSON.parse(readFileSync("public/support/programs.json", "utf8"));
const fits: Fits = JSON.parse(readFileSync("public/support/fits.json", "utf8"));
const entries = bySchedule(indexCatalog(programs), "202612241200");
const find = (place: Place, region = "") => guide(filterCatalog(entries, { ...initial, region }, []).results, fits, place, region);
const lead = (g: ReturnType<typeof find>) => g.list.slice(0, g.first.size).map(p => p.id);

describe("위치 짚기", () => {
  it("모집이 끝나지 않은 사업에는 모두 자격 정보가 있고, 쓰는 낱말이 정해져 있다", () => {
    expect(entries.filter(p => p.status !== "마감" && !fits[p.id]).map(p => p.id)).toEqual([]);
    expect(Object.keys(fits).filter(id => !programs.some(p => String(p.id) === id))).toEqual([]);
    const words = new Set([...Object.keys(questions), "any", "base", "none"]), needs = new Set(["proto", "sales", "credit", ...proofs.map(p => p.id)]);
    for (const fit of Object.values(fits)) if (!fit.x) {
      expect(fit.q.filter(q => !words.has(q))).toEqual([]);
      expect((fit.needs ?? []).filter(n => !needs.has(n))).toEqual([]);
    }
  });

  it("고객 근거가 없으면 무엇을 만들었든 고객부터, 근거가 있으면 PoC · MVP · 재구매 · 확장 순서", () => {
    for (const hold of holds.keys()) expect(focusOf({ hold, reaction: 0 })).toEqual(["customer"]);
    expect(focusOf({ hold: 0 })).toEqual(["customer"]);
    expect(focusOf({ hold: 1, reaction: 1 })).toEqual(["works"]);
    expect(focusOf({ hold: 2, reaction: 2 })).toEqual(["works", "wants"]);
    expect(focusOf({ hold: 3, reaction: 3, biz: true })).toEqual(["field"]);
    expect(focusOf({ hold: 4, reaction: 1 })).toEqual(["wants"]);
    expect(focusOf({ hold: 4, reaction: 3 })).toEqual(["repeats"]);
    expect(focusOf({ hold: 4, reaction: 4 })).toEqual(["expands"]);
    for (const hold of holds.keys()) for (const reaction of reactions.keys()) for (const age of [0, 2])
      expect(hereOf({ hold, reaction, age }) > 4).toBe(age > 0);
  });

  it("답이 늘수록 남는 사업이 줄고, 답하지 않은 칸으로는 거르지 않는다", () => {
    const answers: Place[] = [{ hold: 1 }, { hold: 1, reaction: 1 }, { hold: 1, reaction: 1, age: 0 },
      { hold: 1, reaction: 1, age: 0, field: "make" }, { hold: 1, reaction: 1, age: 0, field: "make", life: 0, who: [], proof: [] }];
    const left = answers.map(a => find(a, "대전").list.length);
    expect(left).toEqual([...left].sort((a, b) => b - a));
    expect(left.at(-1)).toBeGreaterThan(5);
    expect(find({}).list.length).toBeGreaterThan(900);
  });

  it("등록 전에는 등록해야 신청하는 사업이 없고, 등록 후에는 등록 전에만 신청하는 사업이 없다", () => {
    const before = find({ hold: 1, reaction: 1, age: 0 }), after = find({ hold: 4, reaction: 2, age: 1 });
    expect(before.list.filter(p => fits[p.id].reg === "after")).toEqual([]);
    expect(after.list.filter(p => fits[p.id].reg === "before")).toEqual([]);
    expect(before.doors[0].id).toBe("before");
    expect(before.doors.find(d => d.id === "reg")!.count).toBeGreaterThan(100);
    expect(after.doors.some(d => d.id === "reg" || d.id === "before")).toBe(false);
  });

  it("문을 누르면 적힌 수만큼 나온다", () => {
    const place: Place = { hold: 1, reaction: 1, age: 0, field: "make", life: 0, who: [], proof: [] };
    for (const { id, count } of find(place, "경기").doors) expect(find({ ...place, door: id }, "경기").list.length).toBe(count);
  });

  it("필요한 요소를 누르면 적힌 수만큼 나오고, 질문에 맞는 요소가 앞에 온다", () => {
    const place: Place = { hold: 2, reaction: 2, age: 0, field: "make", life: 0, who: [], proof: [] };
    const all = find(place, "경기");
    expect(all.elements.length).toBeGreaterThan(2);
    for (const { id, count } of all.elements) expect(find({ ...place, kind: id }, "경기").list.length).toBe(count);
    expect(find({ hold: 0, age: 0 }).elements.map(e => e.id)).toEqual(["people"]);
    expect(find({ hold: 4, reaction: 4, age: 2 }).elements[0].id).toMatch(/invest|reach/);
  });

  it("사람마다 맨 앞에 맞는 사업이 온다", () => {
    const base = { who: [] as string[], proof: [] as string[] };
    // 카페를 준비하는 퇴직자: 연구팀·ICT 사업 대신 소상공인 창업교육
    const cafe = lead(find({ ...base, hold: 1, reaction: 0, age: 0, field: "local", life: 2 }, "대전"));
    expect(cafe).toEqual(expect.arrayContaining([474, 483]));
    expect(cafe).not.toContain(21);
    // 어떤 회사가 쓸지 모르는 연구원
    expect(lead(find({ ...base, hold: 3, reaction: 0, age: 0, field: "make", life: 0, who: ["researcher", "student"], proof: ["tech", "team"] }, "대전"))).toContain(21);
    // 아이템이 없는 사람에게 자금 · 특허 · 공간을 앞세우지 않는다
    for (const id of lead(find({ ...base, hold: 0, age: 0, life: 0 }, "충북"))) expect(["mentor", "learn", "net"]).toContain(fits[id].kind);
    // 투자를 받지 않은 팀에게 팁스 · 립스를 앞세우지 않고, 받으면 열린다
    const team: Place = { ...base, hold: 4, reaction: 4, age: 2, field: "ict", life: 0, proof: ["site", "team"] };
    expect(find(team, "서울").list.map(p => p.id)).not.toContain(1478);
    expect(find({ ...team, proof: ["site", "team", "invested", "tech"] }, "서울").list.map(p => p.id)).toContain(1478);
  });

  it("맨 앞 다섯은 같은 사업이 겹치지 않고, 좁은 분야 사업이 없다", () => {
    for (const { id: field } of fields) for (const hold of [1, 2, 3, 4]) for (const reaction of reactions.keys()) for (const age of [0, 2]) {
      const g = find({ hold, reaction, age, field, life: 0, who: [], proof: [] }, "부산");
      expect(g.first.size).toBeLessThanOrEqual(5);
      expect(lead(g).some(id => fits[id].only || fits[id].x)).toBe(false);
    }
  });

  it("자격을 읽지 않은 새 공고는 맨 뒤에 남는다", () => {
    const [sample] = entries.filter(p => p.status === "접수 중");
    const g = guide([{ ...sample, id: 9_000_000, stage: "" }, ...entries], fits, { hold: 1, reaction: 1, age: 0 });
    expect(g.list.at(-1)!.id).toBe(9_000_000);
    expect(g.notes.get(9_000_000)!.check).toEqual(["신청 자격"]);
  });

  it("저장한 답이 이상하면 그 칸만 버린다", () => {
    expect(readPlace({ hold: 9, reaction: 2, field: "x", who: [people[0].id, 3], door: "reg" }))
      .toEqual({ hold: undefined, reaction: 2, age: undefined, life: undefined, who: ["women"], proof: undefined, door: "reg" });
    expect(readPlace("x")).toBeUndefined();
  });
});
