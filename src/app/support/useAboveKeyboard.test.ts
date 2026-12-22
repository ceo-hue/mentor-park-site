import { describe, expect, it } from "vitest";
import { keyboardLift } from "./useAboveKeyboard";

// 812px 화면, 검색창은 아래에서 12px 위 (아래 끝 800)
const lift = (height: number, offsetTop = 0, scale = 1) => keyboardLift(800, 812, { height, offsetTop, scale });

describe("keyboardLift", () => {
  it("키보드가 없거나 주소창만 움직이면 그대로 둔다", () => {
    expect(lift(812)).toBeUndefined();
    expect(lift(740)).toBeUndefined();
  });
  it("키보드가 올라오면 키보드 바로 위 8px 에 놓는다", () => {
    expect(800 - lift(476)!).toBe(476 - 8);
  });
  it("아이폰이 화면을 밀어 올려도 보이는 영역 아래 끝에 맞춘다", () => {
    expect(800 - lift(476, 200)!).toBe(676 - 8);
    expect(lift(476, 336)).toBe(0);
  });
  it("두 손가락 확대는 키보드로 보지 않는다", () => {
    expect(lift(406, 0, 2)).toBeUndefined();
  });
});
