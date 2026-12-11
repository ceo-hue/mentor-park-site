import { describe, expect, it } from "vitest";
import { readGroups, readPlan } from "./settings-form";

const form = (entries: [string, string][]) => {
  const f = new FormData();
  for (const [k, v] of entries) f.append(k, v);
  return f;
};

describe("readPlan", () => {
  it("keeps 1:1 rounds only when they have a title, as before", () => {
    const r = readPlan(form([["title_1", "검토"], ["mode_1", "remote"], ["title_2", ""], ["mode_2", "in_person"]]), 2);
    expect(r.error).toBeUndefined();
    expect(r.error === undefined && r.plan).toEqual([{ no: 1, title: "검토", mode: "remote" }]);
  });

  it("keeps group rounds even without a title and records the group type", () => {
    const r = readPlan(form([["mode_1", "in_person"], ["kind_1", "group"], ["gtype_1", "slot"], ["title_2", "팀 회의"], ["mode_2", "in_person"], ["kind_2", "group"], ["gtype_2", "team"], ["place_2", "센터"]]), 2);
    expect(r.error === undefined && r.plan).toEqual([
      { no: 1, title: "", mode: "in_person", kind: "group", group_type: "slot" },
      { no: 2, title: "팀 회의", mode: "in_person", kind: "group", group_type: "team" },
    ]);
  });

  it("rejects a round that starts after it ends", () => {
    const r = readPlan(form([["title_1", "검토"], ["mode_1", "remote"], ["from_1", "2026-12-10"], ["until_1", "2026-12-01"]]), 1);
    expect(r.error).toMatch(/1회차/);
  });
});

describe("readGroups", () => {
  const opts = { sessions: 3, crew: new Set(["m1"]), newId: () => "gnew0001" };
  const row = (id: string, name: string, round: string, extra: [string, string][] = []): [string, string][] => [
    ["gid", id], ["gname", name], ["gcap", "5"], ["gdate", ""], ["gstart", ""], ["gend", ""], ["gmode", ""], ["gplace", ""], ["gnote", ""], ["ground", round], ...extra,
  ];

  it("splits teams (no round) from a round's time-slot groups", () => {
    const r = readGroups(form([...row("gaaa1", "팀 A", ""), ...row("gbbb1", "화 14시", "2", [["gmentors_gbbb1", "m1"], ["gmentors_gbbb1", "nobody"]])]), opts);
    expect(r.error === undefined && r.groups).toEqual([
      { id: "gaaa1", name: "팀 A", capacity: 5, mentors: [] },
      { id: "gbbb1", name: "화 14시", capacity: 5, mentors: ["m1"], round: 2 },
    ]);
  });

  it("drops a round number outside the project and asks for empty names", () => {
    const outside = readGroups(form(row("gaaa1", "그룹 A", "9")), opts);
    expect(outside.error === undefined && outside.groups[0].round).toBeUndefined();
    expect(readGroups(form(row("gaaa1", "", "2")), opts).error).toMatch(/2회차 시간대 그룹/);
  });
});
