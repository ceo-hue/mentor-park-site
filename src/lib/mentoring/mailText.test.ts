import { describe, expect, it } from "vitest";
import { fillVars } from "./mailText";

describe("메일 문구 자리표시", () => {
  it("{멘토링}을 멘토링 이름으로 채운다", () => {
    expect(fillVars("{멘토링} 일정 안내", { 멘토링: "청년창업 멘토링" })).toBe("청년창업 멘토링 일정 안내");
  });

  it("예전에 저장한 {프로젝트}도 그대로 채운다", () => {
    expect(fillVars("[온에어플래닛] {프로젝트} 안내", { 멘토링: "청년창업" })).toBe("[온에어플래닛] 청년창업 안내");
  });

  it("모르는 자리표시는 남겨 둔다", () => {
    expect(fillVars("{없음}", { 멘토링: "x" })).toBe("{없음}");
  });
});
