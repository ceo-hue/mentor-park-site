import { afterEach, describe, expect, it, vi } from "vitest";
import { dateLabel, slotLabel, todayKST } from "./config";
import { dueFollowUps, type StoredContact } from "./contacts";

afterEach(() => vi.useRealTimers());

describe("todayKST: 서버가 어디 있든 한국 날짜", () => {
  it.each([
    ["2026-12-06T14:59:00Z", "2026-12-06"], // 23:59
    ["2026-12-06T15:00:00Z", "2026-12-07"], // 다음 날 00:00
    ["2026-12-31T15:00:00Z", "2027-01-01"],
  ])("%s → %s", (iso, day) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(iso));
    expect(todayKST()).toBe(day);
  });
});

describe("화면에 쓰는 날짜·시간", () => {
  it("dateLabel", () => {
    expect(dateLabel("2026-12-08")).toBe("12월 8일 (화)");
    expect(dateLabel("2027-01-01")).toBe("1월 1일 (금)");
  });
  it("slotLabel", () => {
    expect(slotLabel(9)).toBe("09:00 ~ 10:00");
    expect(slotLabel(14)).toBe("14:00 ~ 15:00");
  });
});

describe("dueFollowUps: 일정 탭 '처리할 일'의 다음 연락", () => {
  const contact = (email: string, next_at: string | null, next_text = "") =>
    ({ id: email, mentor: "m", kind: "company", email, org: "", person: email.split("@")[0], next_at, next_text }) as unknown as StoredContact;

  it("오늘이거나 지난 것만, 날짜순으로", () => {
    const due = dueFollowUps([contact("c@x.com", "2026-12-07", "제안서"), contact("a@x.com", "2026-12-08"), contact("b@x.com", "2026-12-01"), contact("d@x.com", null)], "2026-12-07");
    expect(due.map((d) => d.email)).toEqual(["b@x.com", "c@x.com"]);
    expect(due[1]).toMatchObject({ at: "2026-12-07", text: "제안서", name: "c" });
  });
});
