import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { mobileNumber, smsBytes, smsType, solapiAuth } from "./sms";
import { bookingText, dayWord, groupReminderText, reminderText } from "./smsText";

describe("mobileNumber", () => {
  it("keeps digits of Korean mobile numbers", () => {
    expect(mobileNumber("010-1234-5678")).toBe("01012345678");
    expect(mobileNumber(" 010 1234 5678 ")).toBe("01012345678");
    expect(mobileNumber("+82 10-1234-5678")).toBe("01012345678");
    expect(mobileNumber("011-123-4567")).toBe("0111234567");
  });
  it("rejects landlines, blanks and junk", () => {
    expect(mobileNumber("02-123-4567")).toBeNull();
    expect(mobileNumber("")).toBeNull();
    expect(mobileNumber(null)).toBeNull();
    expect(mobileNumber("010-12")).toBeNull();
  });
});

describe("smsBytes / smsType", () => {
  it("counts Korean as 2 bytes and ASCII as 1", () => {
    expect(smsBytes("abc")).toBe(3);
    expect(smsBytes("가나")).toBe(4);
    expect(smsBytes("가 a")).toBe(4);
  });
  it("switches to LMS past 90 bytes", () => {
    expect(smsType("가".repeat(45))).toBe("SMS");
    expect(smsType("가".repeat(46))).toBe("LMS");
  });
});

describe("solapiAuth", () => {
  it("signs date + salt with the secret as hex, without milliseconds", () => {
    const now = new Date("2026-12-06T01:02:03.456Z");
    const salt = "a".repeat(32);
    const header = solapiAuth("KEY", "SECRET", now, salt);
    const date = "2026-12-06T01:02:03Z";
    const signature = createHmac("sha256", "SECRET").update(date + salt).digest("hex");
    expect(header).toBe(`HMAC-SHA256 apiKey=KEY, date=${date}, salt=${salt}, signature=${signature}`);
  });
  it("makes a fresh 32-character salt each time", () => {
    const a = solapiAuth("K", "S").match(/salt=(\w+)/)![1];
    const b = solapiAuth("K", "S").match(/salt=(\w+)/)![1];
    expect(a).toHaveLength(32);
    expect(a).not.toBe(b);
  });
});

const booking = { name: "김테스트", mentor: "park-yonggeun", date: "2026-12-08", hour: 10, meeting_mode: "in_person" as const, meeting_place: "관악S밸리 3층" };
const url = "https://onairplanet.com/mentoring/request/abc";

describe("bookingText", () => {
  it("writes confirm, change, decline and cancel texts with the link", () => {
    const confirmed = bookingText(booking, "confirmed", url)!;
    expect(confirmed).toContain("12월 8일 (화) 10:00");
    expect(confirmed).toContain("확정되었습니다");
    expect(confirmed).toContain("장소: 관악S밸리 3층");
    expect(confirmed.endsWith(url)).toBe(true);
    expect(bookingText(booking, "updated", url)).toContain("진행 정보가 바뀌었습니다");
    expect(bookingText(booking, "declined", url)).toContain("다른 시간");
    expect(bookingText(booking, "cancelled", url)).toContain("취소되었습니다");
  });
  it("sends nothing for other mail kinds", () => {
    expect(bookingText(booking, "received", url)).toBeNull();
    expect(bookingText(booking, "extra", url)).toBeNull();
  });
  it("points remote sessions to the page for the link", () => {
    expect(bookingText({ ...booking, meeting_mode: "remote", meeting_place: "" }, "confirmed", url)).toContain("접속 링크는 아래 페이지");
  });
});

describe("reminders", () => {
  it("says 내일 for tomorrow and 오늘 for today", () => {
    expect(dayWord("2026-12-08", "2026-12-07")).toBe("내일");
    expect(dayWord("2026-12-07", "2026-12-07")).toBe("오늘");
    expect(dayWord("2026-12-10", "2026-12-07")).toBe("12월 10일 (목)");
    expect(dayWord("2027-01-01", "2026-12-31")).toBe("내일");
  });
  it("writes the 1:1 and group reminders", () => {
    expect(reminderText(booking, url, "2026-12-07")).toContain("내일 10:00");
    const group = groupReminderText({ name: "이테스트", projectName: "테스트 IR", date: "2026-12-08", group: { name: "그룹 A", when: "12월 8일 (화) 14:00~16:00", mode: "remote" } }, "2026-12-07");
    expect(group).toContain("내일 테스트 IR 그룹 A 그룹 멘토링");
    expect(group).toContain("비대면 접속 링크는 메일에 있습니다");
  });
});
