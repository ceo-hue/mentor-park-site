import { describe, expect, it } from "vitest";
import { events } from "@/content/events";
import { mentors } from "@/content/mentors";
import { allEvents, customEvents, customKey, draftOf, emptyDraft, eventFromDraft, findEventIn, isCustomEvent, newEventSlug, publicFeaturedEvents } from "./custom-events";
import { settingsOf, type SiteOverride } from "./overrides";

const mentor = mentors[0].slug;
const draft = { ...emptyDraft("2027-03-10"), title: "  재창업  캠프 ", speakers: [mentor, "nobody"], sessions: [{ start: "15:00", end: "16:00", title: "특강", detail: "", speaker: mentor }, { start: "14:00", end: "15:00", title: "등록", detail: "", speaker: "" }] };

describe("eventFromDraft", () => {
  it("cleans the draft into an event", () => {
    const r = eventFromDraft(draft, "camp-2027");
    if ("error" in r) throw new Error(r.error);
    expect(r.event.title).toBe("재창업 캠프");
    expect(r.event.speakers).toEqual([mentor]);
    expect(r.event.sessions.map((s) => s.title)).toEqual(["등록", "특강"]);
    expect(r.event.featuredUntil).toBe("2027-03-10");
    expect(r.event.venue).toBeUndefined();
    expect(r.event.poster).toBe("");
  });

  it("refuses missing or wrong fields", () => {
    expect(eventFromDraft({ ...draft, title: "" }, "x")).toHaveProperty("error");
    expect(eventFromDraft({ ...draft, date: "2027-3-1" }, "x")).toHaveProperty("error");
    expect(eventFromDraft({ ...draft, start: "17:00", end: "16:00" }, "x")).toHaveProperty("error");
    expect(eventFromDraft({ ...draft, sessions: [{ start: "10:00", end: "09:00", title: "a" }] }, "x")).toHaveProperty("error");
    expect(eventFromDraft({ ...draft, submitEmail: "not-mail" }, "x")).toHaveProperty("error");
    expect(eventFromDraft(null, "x")).toHaveProperty("error");
  });

  it("keeps only https map links", () => {
    const venue = { ...draft.venue, name: "센터", map: "javascript:alert(1)" };
    const r = eventFromDraft({ ...draft, venue }, "x");
    if ("error" in r) throw new Error(r.error);
    expect(r.event.venue?.map).toBeUndefined();
  });

  it("round-trips through the editor fields", () => {
    const r = eventFromDraft(draft, "camp-2027");
    if ("error" in r) throw new Error(r.error);
    const again = eventFromDraft(draftOf(r.event), "camp-2027");
    expect(again).toEqual(r);
  });
});

describe("newEventSlug", () => {
  it("takes a written slug or makes one from the date", () => {
    expect(newEventSlug("Camp-2027", "2027-03-10", "a1b2c3", () => false)).toEqual({ slug: "camp-2027" });
    expect(newEventSlug("", "2027-03-10", "a1b2c3", () => false)).toEqual({ slug: "event-20270310-a1b2c3" });
    expect(newEventSlug("한글", "2027-03-10", "a", () => false)).toHaveProperty("error");
    expect(newEventSlug("camp", "2027-03-10", "a", (s) => s === "camp")).toHaveProperty("error");
  });
});

describe("custom events in settings", () => {
  const made = eventFromDraft(draft, "camp-2027");
  if ("error" in made) throw new Error(made.error);
  const row = (key: string, data: SiteOverride["data"]): SiteOverride => ({ kind: "event", key, data, updated_at: "" });
  const record = { event: made.event, created_by: "admin", created_at: "", updated_by: "admin", updated_at: "" };

  it("lists them after the code events and finds them", () => {
    const s = settingsOf([row(customKey("camp-2027"), { custom: record })]);
    expect(allEvents(s).length).toBe(events.length + 1);
    expect(findEventIn("camp-2027", s)?.title).toBe("재창업 캠프");
    expect(isCustomEvent("camp-2027", s)).toBe(true);
    expect(isCustomEvent(events[0].slug, s)).toBe(false);
  });

  it("ignores a record whose key and slug disagree or that reuses a code slug", () => {
    const s = settingsOf([
      row(customKey("other"), { custom: record }),
      row(customKey(events[0].slug), { custom: { ...record, event: { ...made.event, slug: events[0].slug } } }),
    ]);
    expect(customEvents(s)).toEqual([]);
  });

  it("features a published one until its day, not a hidden one", () => {
    const shown = settingsOf([row(customKey("camp-2027"), { custom: record })]);
    const hidden = settingsOf([row(customKey("camp-2027"), { custom: record }), row("camp-2027", { hidden: true })]);
    expect(publicFeaturedEvents("2027-03-01", shown).some((e) => e.slug === "camp-2027")).toBe(true);
    expect(publicFeaturedEvents("2027-03-11", shown).some((e) => e.slug === "camp-2027")).toBe(false);
    expect(publicFeaturedEvents("2027-03-01", hidden).some((e) => e.slug === "camp-2027")).toBe(false);
  });
});

describe("backdrop", () => {
  const base = { ...emptyDraft("2026-12-14"), title: "배경 시험" };

  it("defaults to space and stores only a non-default choice", () => {
    expect(emptyDraft("2026-12-14").backdrop).toBe("space");
    const space = eventFromDraft(base, "x");
    if ("error" in space) throw new Error(space.error);
    expect(space.event.backdrop).toBeUndefined();
    expect(draftOf(space.event).backdrop).toBe("space");
    const dawn = eventFromDraft({ ...base, backdrop: "dawn" }, "x");
    if ("error" in dawn) throw new Error(dawn.error);
    expect(dawn.event.backdrop).toBe("dawn");
    expect(eventFromDraft(draftOf(dawn.event), "x")).toEqual(dawn);
  });

  it("ignores an unknown backdrop", () => {
    const r = eventFromDraft({ ...base, backdrop: "url(evil)" }, "x");
    if ("error" in r) throw new Error(r.error);
    expect(r.event.backdrop).toBeUndefined();
  });
});

describe("period, online and tickets", () => {
  const base = { ...emptyDraft("2026-12-14"), title: "후속 멘토링", mentors: [mentor] };

  it("keeps a period, online flag, highlight and tickets", () => {
    const r = eventFromDraft({ ...base, until: "2026-12-25", online: true, highlight: " 강조 ", tickets: 20 }, "x");
    if ("error" in r) throw new Error(r.error);
    expect(r.event.until).toBe("2026-12-25");
    expect(r.event.featuredUntil).toBe("2026-12-25");
    expect(r.event.online).toBe(true);
    expect(r.event.highlight).toBe("강조");
    expect(r.event.tickets).toEqual({ total: 20, until: "2026-12-25" });
    expect(eventFromDraft(draftOf(r.event), "x")).toEqual(r);
  });

  it("refuses a last day before the first, or tickets without mentors", () => {
    expect(eventFromDraft({ ...base, until: "2026-12-01" }, "x")).toHaveProperty("error");
    expect(eventFromDraft({ ...base, mentors: [], tickets: 5 }, "x")).toHaveProperty("error");
    expect(eventFromDraft({ ...base, tickets: 9999 }, "x")).toHaveProperty("error");
  });

  it("drops a last day equal to the first", () => {
    const r = eventFromDraft({ ...base, until: "2026-12-14" }, "x");
    if ("error" in r) throw new Error(r.error);
    expect(r.event.until).toBeUndefined();
  });
});
