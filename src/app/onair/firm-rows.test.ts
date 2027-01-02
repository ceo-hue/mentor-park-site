import { expect, it } from "vitest";
import { branchText, inBranch, isBranch, spread } from "./firm-rows";

it("한 투자사는 드는 갈래마다 놓인다", () => {
  const lab = { name: "부산대학교기술지주", kinds: ["ac", "tips"], lips: false } as never;
  expect(branchText(lab)).toBe("팁스 · AC · 기술지주");
  expect(inBranch(lab, "lips") || inBranch(lab, "vc") || inBranch(lab, "program")).toBe(false);
  expect([isBranch("vc"), isBranch("other"), isBranch(undefined)]).toEqual([true, false, false]);
});
it("위의 줄에서 보인 곳은 아래 줄의 뒤로 가고, 빠지지는 않는다", () => {
  expect(spread([["가", "나", "다"], ["가", "라", "나", "다"], ["나", "가"]], 2)).toEqual([
    { items: ["가", "나", "다"], fresh: 3 }, { items: ["라", "다", "가", "나"], fresh: 2 }, { items: ["나", "가"], fresh: 0 },
  ]);
});
