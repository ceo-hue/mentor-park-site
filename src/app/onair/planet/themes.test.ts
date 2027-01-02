import { existsSync } from "node:fs";
import { expect, it } from "vitest";
import { BOARD } from "@/lib/talk/talk";
import { benefits, type Benefit } from "../benefits";
import { mentorFields } from "../directory";
import { fields } from "../../support/investors/finder";
import { spaceKinds } from "../../support/spaces/range";
import { boardArt, branches, branchesOf, centerArt, centerIcon, fieldArt, originArt, iconOf, sectorArt, themes, vary } from "./themes";

const missing = (arts: string[]) => arts.filter(a => !existsSync(`public/planet/${a}.webp`));

it("지원 종류는 모두 테마 한 곳에만 들어가고, 테마마다 그림이 있다", () => {
  expect(themes.flatMap(t => t.of).sort()).toEqual(Object.keys(benefits).sort());
  expect(missing(themes.map(t => t.art))).toEqual([]);
});
it("게시판과 멘토 분야마다 그림이 있다", () => {
  expect(Object.keys(boardArt)).toEqual([...BOARD]);
  expect(Object.keys(fieldArt)).toEqual(mentorFields.map(f => f.label));
  expect(missing([...Object.values(boardArt), ...Object.values(fieldArt)])).toEqual([]);
});
it("투자 분야와 창업 공간 유형마다 그림이 있다", () => {
  expect(Object.keys(sectorArt)).toEqual(fields);
  expect(Object.keys(centerArt)).toEqual([...spaceKinds]);
  expect(missing([...Object.values(sectorArt), ...Object.values(centerArt)])).toEqual([]);
});
it("센터의 그림은 이름의 분야를 먼저, 없으면 유형을 따른다", () => {
  expect(centerIcon("단국대 생명공학창업보육센터", "창업보육센터")).toBe("research-flask");
  expect(centerIcon("한국해양대학교 해양벤처진흥센터", "창업보육센터")).toBe("local-store");
  expect(centerIcon("건국대학교 창업보육센터", "창업보육센터")).toBe("education-cap");
  expect(centerIcon("성북구 중장년 기술창업센터", "중장년기술창업센터")).toBe("hiring-briefcase");
});
it("투자사는 립스, 팁스, AC, VC, 기술지주 가운데 해당하는 갈래에 모두 든다", () => {
  const names = (f: Parameters<typeof branchesOf>[0]) => branchesOf(f).map(b => b.name);
  expect(names({ name: "한양대학교기술지주회사", kinds: ["tips", "ac", "vc"] })).toEqual(["팁스", "AC", "VC", "기술지주"]);
  expect(names({ name: "CJ ENM", kinds: [], lips: true })).toEqual(["립스"]);
  expect(missing([...branches.map(b => b.art), ...Object.values(originArt)])).toEqual([]);
});
it("같은 그림은 되도록 떨어뜨리고, 하나도 빠뜨리거나 겹치지 않는다", () => {
  expect(vary(["a1", "a2", "b1", "a3", "c1"], x => x[0], 9)).toEqual(["a1", "b1", "c1", "a2", "a3"]);
  expect(vary(["a1", "a2", "a3"], x => x[0], 2)).toEqual(["a1", "a2"]);
});
it("공고의 그림은 이름의 주제를 먼저, 없으면 지원 종류를 따른다", () => {
  const at = (title: string, type: Benefit) => iconOf(title, type);
  expect(at("2027년 지식재산 창출 지원", "biz")).toBe("ip-bulb");
  expect(at("청년 창업 경진대회", "grant")).toBe("competition-trophy");
  expect(at("AI 융합 스타트업 사업화", "biz")).toBe("digital-chip");
  expect(at("AI 기업 입주 모집", "space")).toBe("office");
  expect(at("EQUIPMENT 지원", "tech")).toBe("prototyping-printer");
  expect(at("초기창업패키지", "biz")).toBe("business-rocket");
});
