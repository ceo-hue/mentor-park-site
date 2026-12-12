import { describe, expect, it } from "vitest";
import { changedObject, changedSubject, groupDiff, groupView, joinLabels, unionLabels } from "./groupChange";
import type { ProjectGroup } from "./config";

const base: ProjectGroup = { id: "g1", name: "그룹 B", capacity: 3, mentors: ["m1"], date: "2026-12-10", start: "16:00", end: "18:00", mode: "in_person", place: "센터 3층", note: "노트북 지참" };
const crew = [{ id: "m1", name: "김멘토" }, { id: "m2", name: "진선희", org: "라파엔코 대표" }];
const diff = (patch: Partial<ProjectGroup>) => groupDiff(groupView(base, crew), groupView({ ...base, ...patch }, crew));

describe("그룹 변경 문구", () => {
  it("바뀐 것만 정확히 말한다", () => {
    expect(changedSubject(diff({ place: "센터 5층" }).map((c) => c.label))).toBe("장소가");
    expect(changedSubject(diff({ mentors: ["m2"] }).map((c) => c.label))).toBe("담당 멘토가");
    expect(changedSubject(diff({ start: "15:00", place: "센터 5층" }).map((c) => c.label))).toBe("시간과 장소가");
    expect(changedSubject(diff({ date: "2026-12-11", start: "15:00", place: "센터 5층" }).map((c) => c.label))).toBe("날짜, 시간과 장소가");
    expect(changedSubject(diff({ date: "2026-12-11" }).map((c) => c.label))).toBe("날짜가");
    expect(changedObject(["시간", "장소"])).toBe("시간과 장소를");
    expect(changedObject(["안내 내용"])).toBe("안내 내용을");
  });

  it("담당 멘토는 이름·소속으로 전 → 후를 보여 준다", () => {
    expect(diff({ mentors: ["m2"] })).toEqual([{ field: "mentors", label: "담당 멘토", before: "김멘토", after: "진선희 (라파엔코 대표)" }]);
  });

  it("바뀐 것이 없으면 비어 있다", () => {
    expect(diff({ capacity: 10 })).toEqual([]);
  });

  it("여러 그룹의 바뀐 칸을 정해진 순서로 한 번씩 모은다", () => {
    expect(unionLabels([diff({ place: "x" }), diff({ start: "09:00", place: "y" })])).toEqual(["시간", "장소"]);
    expect(joinLabels(["장소", "담당 멘토"])).toBe("장소와 담당 멘토");
  });
});
