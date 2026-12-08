import { describe, expect, it } from "vitest";
import { calendarFeed, foldLine, icsText, kstToUtc, newCalendarKey, sameCalendarKey, validCalendarKey, type CalendarInput } from "./calendar";
import type { Booking, Project } from "./config";
import type { PersonalEvent } from "./personal";

const booking = (patch: Partial<Booking>): Booking => ({
  id: "b1", token: "t", mentor: "m", date: "2026-12-10", hour: 14, meeting_mode: "in_person", name: "홍길동", org: "예시랩", email: "a@example.com", phone: "010-0000-0000",
  message: "", status: "confirmed", mentor_note: "", meeting_place: "강남 공유오피스", meeting_link: "", project: null, session_no: null, session_done: false,
  created_at: "2026-12-01T00:00:00Z", decided_at: "2026-12-02T00:00:00Z", ...patch,
});

const input = (patch: Partial<CalendarInput> = {}): CalendarInput => ({
  mentor: "m", mentorName: "박멘토", site: "https://onairplanet.com", bookings: [], projects: [], groupSignups: [], personal: [], now: new Date("2026-12-08T00:00:00Z"), ...patch,
});

/** 접힌 줄을 다시 펴서 본다 */
const unfold = (ics: string) => ics.replace(/\r\n /g, "");

describe("calendar feed", () => {
  it("escapes text and folds long lines without splitting Korean characters", () => {
    expect(icsText("a,b;c\\d\ne")).toBe("a\\,b\\;c\\\\d\\ne");
    const long = `SUMMARY:${"가".repeat(60)}`;
    const folded = foldLine(long);
    for (const line of folded.split("\r\n")) expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
    expect(folded.replace(/\r\n /g, "")).toBe(long);
  });

  it("converts Korea time to UTC", () => {
    expect(kstToUtc("2026-12-10", "14:00").toISOString()).toBe("2026-12-10T05:00:00.000Z");
    expect(kstToUtc("2026-12-10", "08:30").toISOString()).toBe("2026-12-09T23:30:00.000Z");
  });

  it("keeps confirmed and waiting bookings, drops declined and cancelled ones", () => {
    const project = { id: "p1", mentor: "m", name: "IR DECK" } as Project;
    const ics = unfold(calendarFeed(input({
      projects: [project],
      bookings: [
        booking({ id: "ok", project: "p1", session_no: 2 }),
        booking({ id: "wait", status: "requested", meeting_mode: "remote", meeting_link: "https://meet.example.com/x" }),
        booking({ id: "no", status: "declined" }),
        booking({ id: "gone", status: "cancelled" }),
        booking({ id: "other", mentor: "someone" }),
      ],
    })));
    expect(ics).toContain("UID:booking-ok@onairplanet.com");
    expect(ics).toContain("SUMMARY:IR DECK 2회차 · 홍길동 (예시랩)");
    expect(ics).toContain("DTSTART:20261210T050000Z");
    expect(ics).toContain("DTEND:20261210T060000Z");
    expect(ics).toContain("LOCATION:강남 공유오피스");
    expect(ics).toContain("SUMMARY:확인 대기 · 멘토링 · 홍길동 (예시랩)");
    expect(ics).toContain("STATUS:TENTATIVE");
    expect(ics).toContain("접속 링크: https://meet.example.com/x");
    expect(ics).not.toContain("booking-no@");
    expect(ics).not.toContain("booking-gone@");
    expect(ics).not.toContain("booking-other@");
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });

  it("adds group sessions and personal events, all-day when there is no time", () => {
    const project = { id: "p1", mentor: "m", name: "창업캠프", group_mode: true, groups: [{ id: "g1", name: "그룹 A", capacity: 8, mentors: [], date: "2026-12-12", start: "10:00", end: "12:00", mode: "in_person", place: "본관 3층" }] } as unknown as Project;
    const personal: PersonalEvent[] = [
      { id: "e1", mentor: "m", date: "2026-12-11", start_time: "", end_time: "", kind: "lecture", kinds: ["lecture"], title: "특강", place: "", memo: "", created_at: "", updated_at: "" },
      { id: "old", mentor: "m", date: "2026-01-01", start_time: "09:00", end_time: "", kind: "other", title: "아주 예전", place: "", memo: "", created_at: "", updated_at: "" },
    ];
    const ics = unfold(calendarFeed(input({ projects: [project], personal, groupSignups: [{ project: "p1", group_id: "g1", status: "confirmed" }] as never })));
    expect(ics).toContain("SUMMARY:창업캠프 · 그룹 A (그룹)");
    expect(ics).toContain("DTSTART:20261212T010000Z");
    expect(ics).toContain("신청 1명 / 정원 8명");
    expect(ics).toContain("SUMMARY:[강의] 특강");
    expect(ics).toContain("DTSTART;VALUE=DATE:20261211");
    expect(ics).toContain("DTEND;VALUE=DATE:20261212");
    expect(ics).not.toContain("아주 예전");
  });

  it("checks secret keys", () => {
    const key = newCalendarKey();
    expect(validCalendarKey(key)).toBe(true);
    expect(sameCalendarKey(key, key)).toBe(true);
    expect(sameCalendarKey(key, null)).toBe(false);
    expect(sameCalendarKey(newCalendarKey(), key)).toBe(false);
    expect(sameCalendarKey("../etc", key)).toBe(false);
  });
});
