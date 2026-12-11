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

describe("참가자 회차 칸에 그룹 회차", () => {
  it("팀은 팀 회차마다, 시간대 그룹은 그 회차에 들어가고 날짜가 지나면 완료", async () => {
    const { projectParticipants } = await import("./participants");
    const project = {
      id: "p1", mentor: "m", name: "P", sessions: 3, status: "active", created_at: "2026-12-01",
      roster: [{ name: "김", email: "kim@example.com", phone: "" }],
      groups,
      plan: [
        { no: 1, title: "검토", mode: "in_person", kind: "one_on_one" },
        { no: 2, title: "팀", mode: "in_person", kind: "group", group_type: "team", until: "2026-12-20" },
        { no: 3, title: "리허설", mode: "in_person", kind: "group", group_type: "slot" },
      ],
    } as unknown as Project;
    const signup = (id: string, group_id: string) => ({ id, token: "", mentor: "m", project: "p1", group_id, name: "김", email: "KIM@example.com", phone: "", company: "", item: "", status: "confirmed" as const, created_at: "" });
    const g = groups.map((x) => (x.id === "s1" ? { ...x, date: "2026-12-10", start: "14:00" } : x));
    const [kim] = projectParticipants({ ...project, groups: g }, [], [signup("a", "t2"), signup("b", "s1")], "2026-12-12");
    expect(kim.rounds.map((r) => [r.session_no, r.group, r.session_done, r.hour])).toEqual([
      [2, "팀 B", false, -1],
      [3, "화 14시", true, 14],
    ]);
  });
});

describe("안내 메일 회차 카드", () => {
  it("그룹 회차는 방식·장소 대신 그룹 안내를 보인다", async () => {
    const { buildInvite } = await import("./mails/invite");
    const { html } = buildInvite({
      mentor: "park-yonggeun", to: "", name: "김", projectName: "P", intro: "", url: "https://example.com", password: "", qr: Buffer.from(""),
      sessions: [
        { no: 1, mode: "in_person", title: "검토", period: "", place: "센터" },
        { no: 2, mode: "in_person", title: "리허설", period: "", place: "센터", group: "신청 화면에서 이 회차의 시간대 그룹 하나를 고릅니다." },
      ],
    });
    expect(html).toContain("신청 화면에서 이 회차의 시간대 그룹 하나를 고릅니다.");
    expect(html.match(/대면 장소: 센터/g)?.length).toBe(1);
  });
});
