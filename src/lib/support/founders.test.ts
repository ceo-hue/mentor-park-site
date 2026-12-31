import { describe, expect, it } from "vitest";
import { foundersOf, withoutExcluded, yearsIn } from "./founders";

const all = ["예비", "초기", "도약"];
describe("신청할 수 있는 창업 기간", () => {
  it("7년미만 하나만 고른 공고는 창업 첫해부터 받고, 3년 초과라고 적으면 그대로 둔다", () => {
    expect(foundersOf(["도약"], "서울시 소재 7년 미만의 창업기업")).toEqual(["초기", "도약"]);
    expect(foundersOf(["도약"], "예비창업자 또는 창업한지 7년 미만 창업자")).toEqual(all);
    expect(foundersOf(["도약"], "3년 초과 7년 이내 청년사업자")).toEqual(["도약"]);
  });
  it("모든 칸을 골랐어도 기업만 받는 공고는 예비창업자에게 보이지 않는다", () => {
    expect(foundersOf(all, "20인 이하 소규모 중소기업")).toEqual(["초기", "도약"]);
    for (const target of ["(예비)창업자 및 중소기업", "농산업 분야 창업 희망자", "건축물을 사용하려는 개인 또는 법인", "창업에 관심 있는 재학생", "사업자등록이 되어 있지 않은 자, 창업기업", "Representative of a (prospective) startup"])
      expect(foundersOf(all, target)).toEqual(all);
    expect(foundersOf(all, "예비사회적기업")).toEqual(["초기", "도약"]);
  });
  it("창업자를 말하지 않는 공고는 비우고, 글이 없으면 공식 자료를 따른다", () => {
    expect(foundersOf(all, "특별귀화 희망자")).toEqual([]);
    expect(foundersOf(["초기"], "")).toEqual(["초기"]);
    expect(foundersOf(all, "스타트업 / 제외 대상: 예비창업자, 휴폐업 기업")).toEqual(all);
    expect(withoutExcluded("중소기업 / 제외 대상: 체납 기업")).toBe("중소기업");
  });
  it("글에서 햇수를 읽고, 창업과 상관없는 햇수는 읽지 않는다", () => {
    expect(yearsIn("창업 후 7년 이내의 중소기업")).toEqual(["초기", "도약"]);
    expect(yearsIn("업력 3년 미만")).toEqual(["초기"]);
    expect(yearsIn("창업 3년 초과 7년 이내")).toEqual(["도약"]);
    expect(yearsIn("최근 3년 이내 수상한 기업")).toEqual([]);
  });
});
