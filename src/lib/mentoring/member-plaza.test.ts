import { describe, expect, it } from "vitest";
import { validChoice } from "./member-plaza";

describe("validChoice", () => {
  it("accepts saved mentors and investors as likes only", () => {
    expect(validChoice("liked", "mentor:oh-hyunju")).toBe(true);
    expect(validChoice("liked", "investor:2")).toBe(true);
    expect(validChoice("schedule", "mentor:oh-hyunju")).toBe(false);
    expect(validChoice("liked", "mentor:Oh Hyunju")).toBe(false);
    expect(validChoice("liked", "investor:abc")).toBe(false);
  });
  it("keeps the plaza ids", () => {
    expect(validChoice("liked", "event:members-day-2026")).toBe(true);
    expect(validChoice("schedule", "support:12")).toBe(true);
  });
});
