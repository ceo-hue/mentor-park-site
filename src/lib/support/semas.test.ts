import { describe, expect, it, vi } from "vitest";
import { getStatus } from "@/app/support/catalog";
import { catalogOf } from "./feed";
import { fromSemas } from "./semas";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));

const row = {
  공고일련번호: 604, 공고명: "2026년 현장방문교육 멘토 모집", 모집유형: "수행기관",
  접수시작일: "2026-02-27", 접수종료일: "2026-03-18", 사업시작일자: "2026-01-01",
};

describe("소상공인시장진흥공단 공고 현황", () => {
  it("제목과 마감일이 같아도 모집 유형별 공고를 구분한다", () => {
    const first = fromSemas(row);
    const other = fromSemas({ ...row, 공고일련번호: 605, 모집유형: "컨설턴트" });
    expect(catalogOf([], [first, first, other]).map(p => p.target)).toEqual(["수행기관", "컨설턴트"]);
    expect(getStatus(first, "202602011200")).toBe("접수 예정");
    expect(getStatus(first, "202603201200")).toBe("마감");
  });

  it("시작일과 종료일이 뒤집힌 자료는 접수 중으로 표시하지 않는다", () => {
    const notice = fromSemas({ ...row, 접수시작일: "2026-03-19" });
    expect(notice.period).toBe("기간 확인 필요");
    expect(getStatus(notice, "202612311300")).toBe("일정 확인");
    expect(notice.semas.receptionYear).toBe("2026");
  });
});
