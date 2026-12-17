import { describe, expect, it } from "vitest";
import { plazaState } from "./onair-state";

describe("plazaState", () => {
  const today = "2026-12-17";
  it("is live while requests are open, even after the event day", () => {
    expect(plazaState({ date: "2026-12-09", tickets: { total: 20, until: "2026-12-22" } }, today, 5)).toBe("live");
  });
  it("is not live once the tickets run out after the event", () => {
    expect(plazaState({ date: "2026-12-09", tickets: { total: 20, until: "2026-12-22" } }, today, 0)).toBe("past");
  });
  it("is live during a multi-day event and upcoming before it", () => {
    expect(plazaState({ date: "2026-12-15", until: "2026-12-19" }, today, null)).toBe("live");
    expect(plazaState({ date: "2027-01-10" }, today, null)).toBe("upcoming");
    expect(plazaState({ date: "2026-12-10" }, today, null)).toBe("past");
  });
});
