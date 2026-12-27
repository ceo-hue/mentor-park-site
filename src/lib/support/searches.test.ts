import { describe, expect, it } from "vitest";
import { cleanWords, firstDay, rankWords } from "./searches";

describe("지원사업 검색 기록", () => {
  it("띄어쓰기와 대소문자를 맞춘다", () => {
    expect(cleanWords("  서울   시제품 ")).toBe("서울 시제품");
    expect(cleanWords("KAIST")).toBe("kaist");
    expect(cleanWords("돈")).toBe("돈");
  });
  it("연락처와 주소, 적다 만 글자, 긴 문장은 버린다", () => {
    for (const text of ["hong@example.com", "010-1234-5678", "010 1234 5678", "https://example.com/a", "www.example.com", "시제ㅍ", "a", "", "가".repeat(41), null, 3])
      expect(cleanWords(text)).toBeNull();
    expect(cleanWords("2027 예비창업패키지")).toBe("2027 예비창업패키지");
  });
  it("한국 날짜로 30일을 센다", () => {
    expect(firstDay(30, Date.parse("2026-12-26T16:00:00Z"))).toBe("2026-11-28");
  });
  it("여러 날을 합치고, 건수는 최근 것으로 못 찾은 말을 가른다", () => {
    const { missed, popular } = rankWords([
      { day: "2026-12-01", words: "예창패", found: 0, times: 9 }, { day: "2026-12-20", words: "예창패", found: 2, times: 1 },
      { day: "2026-12-20", words: "캠퍼스타운", found: 0, times: 3 }, { day: "2026-12-19", words: "캠퍼스타운", found: 0, times: 1 },
    ]);
    expect(missed).toEqual([{ day: "2026-12-20", words: "캠퍼스타운", found: 0, times: 4 }]);
    expect(popular).toEqual([{ day: "2026-12-20", words: "예창패", found: 2, times: 10 }]);
  });
});
