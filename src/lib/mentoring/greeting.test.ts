import { describe, expect, it } from "vitest";
import { splitGreeting, withGreeting } from "./greeting";

describe("splitGreeting", () => {
  it("uses the greeting line written in the field, with the name filled in", () => {
    expect(splitGreeting(withGreeting("안내드립니다."), "김대표")).toEqual({ hello: "김대표 대표님, 안녕하세요.", body: "안내드립니다." });
  });
  it("keeps an edited greeting line", () => {
    expect(splitGreeting("{이름}님, 안녕하세요!\n\n첫 문단\n\n둘째 문단", "이대표")).toEqual({ hello: "이대표님, 안녕하세요!", body: "첫 문단\n\n둘째 문단" });
  });
  it("adds the usual greeting to text without one (older scheduled mail)", () => {
    expect(splitGreeting("안내드립니다.", "박대표")).toEqual({ hello: "박대표 대표님, 안녕하세요.", body: "안내드립니다." });
  });
});
