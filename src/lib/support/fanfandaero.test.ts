import { afterEach, describe, expect, it, vi } from "vitest";
import { getStatus } from "@/app/support/catalog";
import { collectFanfan, fanfanFeed, fromFanfanApi, fromFanfanBoard } from "./fanfandaero";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

const api = {
  공개여부: "공개함", 지원사업코드: 202604010000, 지원사업명: "동반성장몰", 모집시작일: "2026-01-05",
  모집종료일: "2026-12-31", 운영기관: "한국중소벤처기업유통원", 사업목적: "중소기업 판로 확대",
};
const row = {
  sprtBizCd: "202604010000", sprtBizNm: "동반성장몰 변경 공고", sprtBizTrgtNm: "소상공인",
  rcritBgngYmd: "20260105", rcritEndYmd: "20270108", rcritEndTime: "17:00:00", aplyPsblYn: "Y",
};

describe("판판대로", () => {
  it("공개 자료만 노출하며 지난 일정만으로 접수 중이라고 표시하지 않는다", () => {
    expect(fromFanfanApi({ ...api, 공개여부: "공개안함" })).toBeNull();
    expect(fromFanfanApi({ ...api, 공개여부: "" })).toBeNull();
    expect(getStatus(fromFanfanApi(api)!, "202612311100")).toBe("일정 확인");
    expect(getStatus(fromFanfanApi(api)!, "202701011100")).toBe("마감");
  });

  it("모집 예정, 조기 마감, 예산 소진 조건과 마감 시각을 구분한다", () => {
    const status = (change: Partial<Parameters<typeof fromFanfanBoard>[0]>) =>
      getStatus(fromFanfanBoard({ ...row, ...change }), "202612311400");
    expect(status({})).toBe("접수 중");
    expect(status({ rcritRlsYn: "Y" })).toBe("접수 예정");
    expect(status({ aplyDdlnYn: "Y" })).toBe("마감");
    expect(status({ rcritEndChk: "Y" })).toBe("수시 공고");
    expect(status({ rcritEndChk: "Y", rcritBgngYmd: "20251231" })).toBe("수시 공고");
    expect(status({ rcritEndChk: "Y", rcritBgngYmd: "20251231", aplyDdlnYn: "Y" })).toBe("마감");
    expect(fromFanfanBoard({ ...row, rcritEndChk: "Y" }).end).toBeUndefined();
    expect(getStatus(fromFanfanBoard(row), "202701081701")).toBe("마감");
    expect(() => fromFanfanBoard({ ...row, sprtBizCd: "../" })).toThrow();
  });

  it("실시간 모집 정보로 덮어쓰고 이전 자료의 사업목적을 유지한다", async () => {
    vi.stubEnv("KSTARTUP_API_KEY", "unit-test-key");
    vi.stubGlobal("fetch", vi.fn(async (url: string) => url.includes("api.odcloud.kr")
      ? Response.json({ data: [api, { ...api, 지원사업코드: 202604010001, 공개여부: "공개안함" }], totalCount: 2 })
      : Response.json({ sprtBizApplList: [row], sprtBizApplListTotCnt: 1 })));
    const { notices } = await fanfanFeed();
    expect(notices).toHaveLength(1);
    expect(notices[0]).toMatchObject({ name: row.sprtBizNm, benefit: api.사업목적, end: "202701081700",
      url: "https://fanfandaero.kr/portal/v2/preSprtBizPbancDetail.do?sprtBizCd=202604010000" });
  });

  it("전체 건수가 맞지 않으면 새 목록으로 저장하지 않는다", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ sprtBizApplList: [row], sprtBizApplListTotCnt: 2 })));
    await expect(collectFanfan()).rejects.toThrow("Incomplete");
  });

  it.runIf(process.env.TEST_FANFAN === "1")("공공데이터와 공개 게시판 실조회", async () => {
    const { notices, count, archiveCount, at } = await fanfanFeed();
    expect(archiveCount).toBeGreaterThan(0);
    expect(at).toBeTruthy();
    expect(count).toBeDefined();
    expect(new Set(notices.map(p => p.id)).size).toBe(notices.length);
    expect(notices.every(p => p.id < 10000000000 && p.url.endsWith(p.fanfan.code))).toBe(true);
  }, 20000);
});
