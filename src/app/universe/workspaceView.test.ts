import { describe, expect, it } from "vitest";
import { badge, splitCalendar } from "./workspaceView";

const item = (title: string, rest = {}) => ({ kind: "멘토링", title, info: "", ...rest });
const today = "2026-12-23";

describe("내 우주 유리판", () => {
  it("남은 날을 D-day로, 날짜가 없으면 상태로 보여준다", () => {
    expect(badge(item("a", { date: "2026-12-25" }), today)).toBe("D-2");
    expect(badge(item("a", { date: "2027-01-01" }), today)).toBe("D-9");
    expect(badge(item("a", { date: today, status: "확정" }), today)).toBe("오늘");
    expect(badge(item("a", { date: "2026-12-20" }), today)).toBe("진행 중");
    expect(badge(item("a", { status: "확인 중" }), today)).toBe("확인 중");
    expect(badge(item("a", { date: "2026-12-01", past: true, status: "완료" }), today)).toBe("완료");
  });
  it("날짜가 정해진 가장 가까운 일정 하나만 크게 보인다", () => {
    const list = [item("진행 중", { date: "2026-12-20" }), item("다음", { date: "2026-12-25" }), item("협의 중"), item("지난", { date: "2026-12-01", past: true })];
    const view = splitCalendar(list, today);
    expect(view.next?.title).toBe("다음");
    expect(view.ahead.map(i => i.title)).toEqual(["진행 중", "협의 중"]);
    expect(view.past).toHaveLength(1);
    expect(view.count).toBe(3);
  });
  it("날짜가 정해진 일정이 없으면 크게 보이지 않는다", () => {
    expect(splitCalendar([item("협의 중")], today).next).toBeUndefined();
  });
});
