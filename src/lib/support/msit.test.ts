import { afterEach, describe, expect, it, vi } from "vitest";
import { getStatus } from "@/app/support/catalog";
import { collectMsit, fromMsit, mergeMsit, msitFeed } from "./msit";
import { parsePage, type MsitRecord } from "./msit-page";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

const record: MsitRecord = [3186944, "2026-12-31", "프론티어AI 사업", "인공지능기술기반정책과"];
const entry = { item: {
  viewUrl: "https://www.msit.go.kr/bbs/view.do?bbsSeqNo=100&nttSeqNo=3186944", pressDt: record[1],
  subject: record[2], deptName: record[3], managerName: "excluded", managerTel: "excluded",
} };
const response = (items = [entry], totalCount = items.length) => ({
  response: [{ header: { resultCode: "00" } }, { body: { items, totalCount, pageNo: "1" } }],
});

describe("과학기술정보통신부 사업공고", () => {
  it("담당자 개인정보는 제외하고 게시일을 모집 기간으로 해석하지 않는다", () => {
    const data = parsePage(response(), 1);
    expect(data.records).toEqual([record]);
    const notice = fromMsit(record);
    expect(notice).toMatchObject({ id: 803186944, msit: { posted: "2026-12-31" } });
    expect(getStatus(notice, "202612311200")).toBe("일정 확인");
    expect(notice.end).toBeUndefined();
    expect(notice.url.endsWith("nttSeqNo=3186944")).toBe(true);
  });

  it("오류 응답, 누락 페이지, 다른 도메인의 원문은 거부한다", () => {
    expect(() => parsePage({ response: [{header: {resultCode: "30"}}] }, 1)).toThrow();
    expect(() => parsePage(response([entry], 2), 1)).toThrow();
    expect(() => parsePage(response([{item:{...entry.item, viewUrl:"https://example.org/bbs/view.do?bbsSeqNo=100&nttSeqNo=1"}}]), 1)).toThrow();
  });

  it("이전 공고와 같은 번호의 수정 공고는 최신 내용으로 교체한다", () => {
    const old: MsitRecord = [123, "2025-01-01", "이전 사업", ""];
    expect(mergeMsit([record], [old, [record[0], record[1], "변경 전", ""]])).toEqual([record, old]);
  });

  it("연결 실패 시 검색용 목록을 쓰되 최신 조회로 표시하지 않는다", async () => {
    vi.stubEnv("KSTARTUP_API_KEY", "test-key");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 503 })));
    const feed = await msitFeed();
    expect(feed.at).toBeNull();
    expect(feed.complete).toBe(false);
    expect(new Set(feed.records.map(r => r[0])).size).toBe(feed.records.length);
    expect(feed.records.length).toBeGreaterThan(4000);
  });

  it.runIf(process.env.TEST_MSIT === "1")("과기정통부 API 실조회", async () => {
    const result = await collectMsit();
    expect(result.records).toHaveLength(50);
    expect(result.total).toBeGreaterThanOrEqual(50);
  }, 20000);
});
