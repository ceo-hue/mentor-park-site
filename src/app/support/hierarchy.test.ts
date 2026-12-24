import { describe, expect, it } from "vitest";
import { leavesSpace } from "./hierarchy";

describe("우주에서 광장으로 나가는 이동", () => {
  it("우주 화면에서 광장으로 갈 때만 블랙홀을 지난다", () => {
    for (const from of ["/", "/universe", "/universe/mentor", "/universe/project", "/support", "/support/investors", "/mentoring/inquiry"])
      expect(leavesSpace(from, "/onair"), from).toBe(true);
  });
  it("밝은 화면에서 가거나 다른 곳으로 갈 때는 지나지 않는다", () => {
    for (const from of ["/onair", "/mentoring/mentors/a", "/mentoring/mentors/a/inquiry", "/events/a", "/pmf/new", "/support/evidence", "/mentoring/admin"])
      expect(leavesSpace(from, "/onair"), from).toBe(false);
    expect(leavesSpace("/universe/mentor", "/support")).toBe(false);
    expect(leavesSpace("/", "/universe")).toBe(false);
  });
});
