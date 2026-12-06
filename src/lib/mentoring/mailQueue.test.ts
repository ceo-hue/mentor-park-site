import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addDate, isPromo, kstAt, nightKST, parseSendAt, whenLabel } from "./mailQueue";

// 지금: 2026-12-07(월) 10:00 한국 시간
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-07T01:00:00Z"));
});
afterEach(() => vi.useRealTimers());

describe("parseSendAt: 화면에서 고른 예약 시각", () => {
  it("비어 있으면 지금 보내기", () => {
    expect(parseSendAt("")).toEqual({ at: null });
    expect(parseSendAt(undefined)).toEqual({ at: null });
  });
  it("한국 시간으로 읽는다", () => {
    expect(parseSendAt("2026-12-08T09:00")).toEqual({ at: "2026-12-08T00:00:00.000Z" });
  });
  it("형식이 다르면 다시 고르게 한다", () => {
    expect(parseSendAt("2026-12-08 09:00").error).toBeTruthy();
    expect(parseSendAt("내일 아침").error).toBeTruthy();
  });
  it("지났거나 1분 안이면 막는다", () => {
    expect(parseSendAt("2026-12-07T09:00").error).toMatch(/지났습니다/);
    expect(parseSendAt("2026-12-07T10:00").error).toMatch(/지났습니다/);
    expect(parseSendAt("2026-12-07T10:02").at).toBe("2026-12-07T01:02:00.000Z");
  });
  it("180일보다 먼 날은 막는다", () => {
    expect(parseSendAt("2027-06-01T09:00").at).toBeTruthy();
    expect(parseSendAt("2027-06-10T09:00").error).toMatch(/180일/);
  });
});

describe("nightKST: 광고성 메일을 못 보내는 밤 9시~아침 8시", () => {
  it.each([
    ["2026-12-07T11:59:00Z", false], // 20:59
    ["2026-12-07T12:00:00Z", true], // 21:00
    ["2026-12-07T17:00:00Z", true], // 02:00
    ["2026-12-06T22:59:00Z", true], // 07:59
    ["2026-12-06T23:00:00Z", false], // 08:00
  ])("%s → %s", (iso, night) => expect(nightKST(iso)).toBe(night));
});

describe("isPromo", () => {
  it("고객 메일이고 제목이 (광고)로 시작할 때만", () => {
    expect(isPromo({ source: "campaign", subject: "(광고) 12월 IR 클래스" })).toBe(true);
    expect(isPromo({ source: "campaign", subject: "12월 일정 안내" })).toBe(false);
    expect(isPromo({ source: "invite", subject: "(광고) 참가 안내" })).toBe(false);
  });
});

describe("한국 시간 날짜 계산", () => {
  it("whenLabel", () => {
    expect(whenLabel("2026-12-09T00:00:00Z")).toBe("12. 9.(수) 09:00");
    expect(whenLabel("2026-12-31T15:30:00Z")).toBe("1. 1.(금) 00:30");
  });
  it("kstAt: 한국 날짜·시각 → ISO", () => {
    expect(kstAt("2026-12-08", 9)).toBe("2026-12-08T00:00:00.000Z");
    expect(kstAt("2026-12-08", 0, 30)).toBe("2026-12-07T15:30:00.000Z");
  });
  it("addDate: 달·해가 바뀌어도", () => {
    expect(addDate("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDate("2027-03-01", -1)).toBe("2027-02-28");
    expect(addDate("2028-03-01", -1)).toBe("2028-02-29");
  });
});
