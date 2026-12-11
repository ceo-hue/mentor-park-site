import { describe, expect, it } from "vitest";
import { groupSections, oneOnOneRoundNos, type Project } from "./config";

const base = { sessions: 3, group_pick: 2 } as Pick<Project, "sessions" | "group_pick">;
const groups = [
  { id: "t1", name: "팀 A", capacity: 5, mentors: [] },
  { id: "t2", name: "팀 B", capacity: 5, mentors: [] },
  { id: "s1", name: "화 14시", capacity: 5, mentors: [], round: 3 },
];

describe("회차별 1:1 | 그룹", () => {
  it("예전 방식이면 모든 회차가 1:1이고 그룹은 한 묶음", () => {
    const p = { ...base, plan: [{ no: 1, title: "검토", mode: "in_person" as const }], groups, group_mode: "session" as const };
    expect(oneOnOneRoundNos(p)).toEqual([1, 2, 3]);
    expect(groupSections(p)).toEqual([{ key: "all", round: null, title: "", word: "그룹", pick: 2, groupIds: ["t1", "t2", "s1"] }]);
  });

  it("그룹 회차는 1:1 예약에서 빠지고, 팀과 회차 시간대 그룹이 따로 묶인다", () => {
    const p = {
      ...base,
      group_mode: "team" as const,
      groups,
      plan: [
        { no: 1, title: "검토", mode: "in_person" as const, kind: "one_on_one" as const },
        { no: 2, title: "팀", mode: "in_person" as const, kind: "group" as const, group_type: "team" as const },
        { no: 3, title: "리허설", mode: "in_person" as const, kind: "group" as const, group_type: "slot" as const },
      ],
    };
    expect(oneOnOneRoundNos(p)).toEqual([1]);
    const s = groupSections(p);
    expect(s.map((x) => [x.key, x.pick, x.groupIds])).toEqual([
      ["team", 2, ["t1", "t2"]],
      ["r3", 1, ["s1"]],
    ]);
    expect(s[1].title).toBe("3회차 · 리허설");
  });

  it("팀 회차가 없으면 팀 묶음도 없다", () => {
    const p = { ...base, group_mode: "session" as const, groups, plan: [{ no: 3, title: "", mode: "in_person" as const, kind: "group" as const, group_type: "slot" as const }] };
    expect(groupSections(p).map((x) => x.key)).toEqual(["r3"]);
    expect(oneOnOneRoundNos(p)).toEqual([1, 2]);
  });
});
