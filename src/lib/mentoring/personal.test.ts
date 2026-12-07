import { describe, expect, it } from "vitest";
import { kindsOf, personalEnded } from "./personal";

describe("personal events", () => {
  it("kindsOf keeps old single-kind rows and orders several kinds", () => {
    expect(kindsOf({ kind: "important", kinds: null })).toEqual(["important"]);
    expect(kindsOf({ kind: "lecture", kinds: [] })).toEqual(["lecture"]);
    expect(kindsOf({ kind: "mentoring", kinds: ["mentoring", "lecture"] })).toEqual(["lecture", "mentoring"]);
  });

  it("personalEnded: past days, today's finished events, all-day the next day", () => {
    const today = "2026-12-08";
    expect(personalEnded({ date: "2026-12-07", start_time: "", end_time: "" }, today, "09:00")).toBe(true);
    expect(personalEnded({ date: "2026-12-09", start_time: "09:00", end_time: "10:00" }, today, "23:00")).toBe(false);
    expect(personalEnded({ date: today, start_time: "09:00", end_time: "11:00" }, today, "10:30")).toBe(false);
    expect(personalEnded({ date: today, start_time: "09:00", end_time: "11:00" }, today, "11:00")).toBe(true);
    expect(personalEnded({ date: today, start_time: "09:00", end_time: "" }, today, "09:30")).toBe(true);
    expect(personalEnded({ date: today, start_time: "", end_time: "" }, today, "23:59")).toBe(false);
  });
});
