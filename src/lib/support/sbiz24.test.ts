import { afterEach, describe, expect, it, vi } from "vitest";
import { getStatus } from "@/app/support/catalog";
import { catalogOf, sourceKey } from "./feed";
import { fromSemas } from "./semas";
import { collectSbiz24, fromSbiz24, mergeNotices, smallBusinessFeed } from "./sbiz24";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

const row = {
  pbancSn: 872, pbancNm: "희망리턴패키지 수정 공고", rcrtTypeCd: "101",
  rcptPd: { from: "2026-12-09 10:00", to: "2027-01-08 17:00" }, aplyPsbltySe: "Y",
};
const external = {
  pbancId: "PBLN_000000000128611", linkPbancNm: "[경남] 상생보험 지원사업", jrsdInstNm: "경상남도",
  sprtTrgtNm: "소상공인", aplyPdEndKornNm: "예산 소진시까지", linkRegDt: "2026-12-30T16:00:00.000Z",
};
const archive = {
  공고일련번호: 872, 공고명: "이전 공고", 모집유형: "소상공인", 접수시작일: "2026-12-09",
  접수종료일: "2027-01-01", 사업시작일자: "2026-01-01",
};

describe("소상공인24", () => {
  it("공단 번호를 유지하고 수정된 마감 시각과 신청 상태를 반영한다", () => {
    const p = fromSbiz24("pbanc", row);
    const old = fromSemas(archive);
    expect(mergeNotices([old], [p])).toEqual([p]);
    expect(old.id).toBe(p.id);
    expect(getStatus(p, "202701081659")).toBe("접수 중");
    expect(getStatus(p, "202701081701")).toBe("마감");
    for (const [flag, label] of [["EX", "접수 예정"], ["N", "마감"]]) {
      expect(getStatus(fromSbiz24("pbanc", { ...row, aplyPsbltySe: flag }), "202612311400")).toBe(label);
    }
  });

  it("같은 번호의 지방정부 공고는 지역과 원문을 따로 유지한다", () => {
    const p = fromSbiz24("lcgPbanc", { ...row, pbancRgn: "충청남도 공주시" });
    expect(p).toMatchObject({ region: "충남", district: "공주시", url: "https://www.sbiz24.kr/#/lcgPbanc/872" });
    expect(catalogOf([], mergeNotices([fromSemas(archive)], [p]))).toHaveLength(2);
  });

  it("유관기관의 비정형 기간과 접두사를 보존하고 기업마당 번호를 인식한다", () => {
    const p = fromSbiz24("extldPbanc", external);
    expect(p).toMatchObject({ period: "예산 소진시까지", region: "경남", semas: { listed: "20261231" } });
    expect(p.end).toBeUndefined();
    expect(sourceKey(p.url)).toBe("bizinfo:128611");
    const direct = { ...p, id: 100128611, semas: undefined, url: "https://www.bizinfo.go.kr/?pblancId=PBLN_000000000128611" };
    expect(catalogOf([], [direct, p])).toEqual([direct]);
    const other = fromSbiz24("extldPbanc", { ...external, pbancId: "128611", applyPd: {from:"2026-01-01", to:"2026-02-28"} });
    expect(other.id).not.toBe(p.id);
    expect(other.end).toBe("202602282359");
    expect(() => fromSbiz24("extldPbanc", { ...external, pbancId: "../" })).toThrow();
  });

  it("불완전한 목록은 저장하지 않고 다른 게시판과 기존 API를 유지한다", async () => {
    vi.stubEnv("KSTARTUP_API_KEY", "test");
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      if (url.includes("odcloud.kr")) return Response.json({ data: [archive], totalCount: 1 });
      const local = JSON.parse(String(init.body)).search.bizMngSeCd === "02";
      const ext = url.endsWith("/exltdPbanc");
      const page = { number: 0, totalElements: local || ext ? 1 : 2, last: true };
      return Response.json({ data: { default: { list: [ext ? external : row], page } } });
    }));
    await expect(collectSbiz24("pbanc")).rejects.toThrow("Incomplete");
    const result = await smallBusinessFeed();
    expect(result.sources.map(s => s.notices.length)).toEqual([0, 1, 1]);
    expect(result.notices).toContainEqual(fromSemas(archive));
  });

  it("분할 조회에서 마지막 페이지까지 수집한다", async () => {
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
      const { startRow } = JSON.parse(String(init.body));
      const list = Array.from({ length: startRow === 0 ? 200 : 1 }, (_, i) => ({ ...row, pbancSn: startRow + i + 1 }));
      const page = { number: startRow / 200, totalElements: 201, last: startRow === 200 };
      return Response.json({ data: { default: { list, page } } });
    }));
    expect((await collectSbiz24("pbanc")).notices).toHaveLength(201);
  });

  it.runIf(process.env.TEST_SBIZ24 === "1")("세 게시판 실조회", async () => {
    const { sources, notices } = await smallBusinessFeed();
    for (const s of sources) {
      console.log(s.board, s.notices.length, JSON.stringify(s.notices).length);
      expect(s.notices.length).toBeGreaterThan(0);
    }
    expect(notices.length).toBeGreaterThan(0);
    expect(new Set(notices.map(p => p.url)).size).toBe(notices.length);
  }, 30000);
});
