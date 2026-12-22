import { describe, expect, it } from "vitest";
import { applyPlan, modes, packages } from "./packages";
import { PROJECT_TOPICS } from "@/lib/mentoring/inquiries";

describe("사업개발 프로젝트 설계", () => {
  it("여섯 분야의 협업 방식별 업무와 의뢰 양식 분류가 빠짐없이 연결된다", () => {
    expect(packages).toHaveLength(6);
    for(const p of packages) {
      expect(new Set(p.tasks).size).toBe(modes.length);
      expect(PROJECT_TOPICS).toContain(p.topic);
    }
  });
  it("기존 문의와 직접 선택한 관심 분야를 유지하고 이전 설계만 교체한다", () => {
    const draft=new Map([["message",["첫 구매처를 찾고 있습니다."]],["topics",["사업계획서"]]]);
    applyPlan(draft,1,[0,3,4,5]);
    expect(draft.get("topics")).toEqual(["법인 설립","B2B 영업","사업 제휴","IR·투자 유치","사업계획서"]);
    applyPlan(draft,2,[1]);
    expect(draft.get("mode")).toEqual(["수행형"]);
    expect(draft.get("message")).toEqual(["첫 구매처를 찾고 있습니다."]);
    expect(draft.get("topics")).toEqual(["PMF·고객 검증","사업계획서"]);
    expect(draft.has("consent")).toBe(false);
  });
});
