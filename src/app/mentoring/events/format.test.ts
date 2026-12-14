import { describe, expect, it } from "vitest";
import type { MentorEvent } from "@/content/events";
import { eventDates, eventStatus, eventWhen } from "./format";

const e = { date: "2026-12-14", until: "2026-12-25", start: "10:00", end: "18:00" } as MentorEvent;

describe("multi-day events", () => {
  it("shows the period without times", () => {
    expect(eventDates(e)).toBe("2026. 12. 14. (월) – 12. 25. (금)");
    expect(eventWhen(e)).toBe(eventDates(e));
    expect(eventWhen({ ...e, until: undefined })).toBe("2026. 12. 14. (월) 10:00–18:00");
  });
  it("is running inside the period and done after it", () => {
    expect(eventStatus(e, "2026-12-10").label).toBe("D-4");
    expect(eventStatus(e, "2026-12-14")).toEqual({ kind: "today", label: "진행 중 · ~12.25" });
    expect(eventStatus(e, "2026-12-25").kind).toBe("today");
    expect(eventStatus(e, "2026-12-26").kind).toBe("done");
    expect(eventStatus({ ...e, until: undefined }, "2026-12-14").label).toBe("오늘 진행");
  });
});
