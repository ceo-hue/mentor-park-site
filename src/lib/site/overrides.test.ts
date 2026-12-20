import { describe, expect, it } from "vitest";
import { events } from "@/content/events";
import { companyWroteLast, eventHidden, featuredUntilOf, isDate, mentorHidden, openCrew, pausedMentorsOf, settingsOf, type SiteOverride } from "./overrides";
import { publicFeaturedEvents } from "./custom-events";

const row = (kind: SiteOverride["kind"], key: string, data: SiteOverride["data"]): SiteOverride => ({ kind, key, data, updated_at: "2026-12-01T00:00:00Z" });

describe("site overrides", () => {
  const e = events[0];

  it("reads mentor and event settings apart", () => {
    const s = settingsOf([row("mentor", "park-yonggeun", { hidden: true }), row("event", e.slug, { featured_until: "2099-01-01" })]);
    expect(mentorHidden("park-yonggeun", s)).toBe(true);
    expect(mentorHidden(e.slug, s)).toBe(false);
    expect(eventHidden(e.slug, s)).toBe(false);
    expect(featuredUntilOf(e, s)).toBe("2099-01-01");
  });

  it("falls back to the date in code when the saved date is not a date", () => {
    const s = settingsOf([row("event", e.slug, { featured_until: "soon" })]);
    expect(featuredUntilOf(e, s)).toBe(e.featuredUntil);
    expect(isDate("2026-12-31")).toBe(true);
    expect(isDate("2026-1-1")).toBe(false);
  });

  it("drops hidden events from the featured list and follows a changed date", () => {
    const day = e.featuredUntil;
    expect(publicFeaturedEvents(day, settingsOf([])).some((x) => x.slug === e.slug)).toBe(true);
    expect(publicFeaturedEvents(day, settingsOf([row("event", e.slug, { hidden: true })])).some((x) => x.slug === e.slug)).toBe(false);
    // 안내 기간을 하루 앞당기면 그날에는 빠진다
    const before = new Date(Date.parse(`${day}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
    expect(publicFeaturedEvents(day, settingsOf([row("event", e.slug, { featured_until: before })])).some((x) => x.slug === e.slug)).toBe(false);
  });

  it("counts a company profile as the company's own only when it saved after the admin's edit", () => {
    const s = settingsOf([row("company", "a@b.test", { admin_at: "2026-12-10T00:00:00Z", company_at: null })]);
    const mark = s.companies.get("a@b.test");
    expect(companyWroteLast("2026-12-10T00:00:00Z", mark)).toBe(false);
    expect(companyWroteLast("2026-12-11T00:00:00Z", mark)).toBe(true);
    expect(companyWroteLast("2026-12-01T00:00:00Z", undefined)).toBe(true);
  });
});

describe("행사에서 잠깐 숨긴 멘토", () => {
  const e = { slug: "demo", mentors: ["a", "b", "c"] };

  it("숨긴 멘토는 행사 멘토단 화면에서 빠지고, 다시 켜면 돌아온다", () => {
    const off = settingsOf([row("event", "demo", { paused_mentors: ["b"] })]);
    expect(openCrew(e, off)).toEqual(["a", "c"]);
    expect(pausedMentorsOf("demo", off)).toEqual(["b"]);
    expect(openCrew(e, settingsOf([]))).toEqual(["a", "b", "c"]);
  });

  it("사이트에서 숨긴 멘토도 함께 빠진다", () => {
    const s = settingsOf([row("mentor", "c", { hidden: true }), row("event", "demo", { paused_mentors: ["a"] })]);
    expect(openCrew(e, s)).toEqual(["b"]);
  });
});
