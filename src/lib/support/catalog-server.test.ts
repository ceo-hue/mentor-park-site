import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SupportFeed } from "@/lib/mentoring/stores/shared";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ unstable_cache: (fn: () => unknown) => fn }));
vi.mock("./documents", () => ({ checkDocuments: async () => ({ pages:new Map(), deferred:new Set(), report:{ok:true,count:0} }) }));
let saved: SupportFeed | null = null;
vi.mock("@/lib/mentoring/store", () => ({
  getStore: () => ({
    getSupportFeed: async () => saved,
    saveSupportFeed: async (feed: Omit<SupportFeed, "updated_at">) => { saved = { ...feed, updated_at: new Date().toISOString() }; },
  }),
}));

const KEY = "secret-test-key";
const item = {
  pblancNm: "새 창업 공고", pblancId: "PBLN_000000000199999", jrsdInsttNm: "서울특별시",
  pblancUrl: "https://www.bizinfo.go.kr/web/lay1/bbs/S1T122C128/AS/74/view.do?pblancId=PBLN_000000000199999",
  reqstBeginEndDe: "20270101 ~ 20270131", hashTags: "서울", trgetNm: "중소기업",
};

describe("매일 공고 받아 오기", () => {
  beforeEach(() => {
    vi.stubEnv("SUPPORT_PUBLIC_FEEDS","off");
    saved = null;
    vi.stubEnv("BIZINFO_API_KEY", KEY);
    vi.stubEnv("KSTARTUP_API_KEY", "");
    vi.stubEnv("ANTHROPIC_API_KEY", "");
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.useRealTimers(); });

  it("받아 온 공고를 저장하고, 20시간 안에는 다시 부르지 않는다", async () => {
    const fetch = vi.fn(async (url: string) => new URL(url).hostname !== "www.bizinfo.go.kr"
      ? new Response(null, { status: 503 }) : Response.json({ jsonArray: [item] }));
    vi.stubGlobal("fetch", fetch);
    const { refreshSupportFeed, supportCatalog } = await import("./catalog-server");
    const first = await refreshSupportFeed();
    expect(first).toMatchObject({ ok: true, added: 1, report: { bizinfo: { ok: true, count: 1 } } });
    expect((await supportCatalog()).programs.some(p => p.name === "새 창업 공고")).toBe(true);
    expect(await refreshSupportFeed()).toMatchObject({ ok: true, skipped: true });
    expect(fetch.mock.calls.filter(([url]) => new URL(url).hostname === "www.bizinfo.go.kr")).toHaveLength(1);
    expect(fetch.mock.calls.filter(([url]) => new URL(url).hostname === "www.sbiz24.kr")).toHaveLength(3);
    expect(fetch.mock.calls.filter(([url]) => new URL(url).hostname === "fanfandaero.kr")).toHaveLength(1);
    expect(fetch.mock.calls.filter(([url]) => new URL(url).hostname === "www.kocca.kr")).toHaveLength(1);
  });

  it("예약 수집 전에도 K-Startup 02의 여러 페이지를 읽는다", async () => {
    vi.resetModules();
    vi.stubEnv("KSTARTUP_API_KEY", KEY);
    vi.stubEnv("CRON_SECRET", "");
    const fetch = vi.fn(async (url: string) => {
      const request = new URL(url);
      if (request.pathname.includes("/msitannouncementinfo/")) return new Response(null, { status: 503 });
      if (request.hostname === "www.kocca.kr") return new Response(null, { status: 503 });
      if (request.hostname === "fanfandaero.kr" || request.pathname.startsWith("/api/15162294/")) return new Response(null, { status: 503 });
      if (request.hostname === "www.sbiz24.kr") return new Response(null, { status: 503 });
      if (request.hostname === "api.odcloud.kr") return Response.json({ totalCount: 1, data: [{
        공고일련번호: 614, 공고명: "대전 오정 소공인특화지원센터 모집", 모집유형: "소상공인",
        사업시작일자: "2026-02-01", 접수시작일: "2026-02-01", 접수종료일: "2027-02-01",
      }] });
      expect(request.pathname).toBe("/B552735/kisedKstartupService02/getAnnouncementInformation02");
      const page = Number(request.searchParams.get("page"));
      // 마감된 공고는 따로 한 쪽만 더 읽는다. 모집 중인 것과 번호가 같으면 모집 중인 것을 쓴다
      if (request.searchParams.get("cond[rcrt_prgs_yn::EQ]") === "N") return Response.json({ matchCount: 3, data: [180001, 170001, 170002].map((no, i) => ({
        pbanc_sn: no, biz_pbanc_nm: "지난 공고 " + no, supt_regin: "서울", support_ctnt: "사업비 지원", pbanc_rcpt_bgng_dt: "20260101", pbanc_rcpt_end_dt: i === 2 ? "20991231" : "20260131" })) });
      return Response.json({ matchCount: 2, data: [{ pbanc_sn: 180000 + page, biz_pbanc_nm: "공고 " + page,
        supt_regin: "전남광주", support_ctnt: "사업비 지원", biz_enyy: "7년미만" }] });
    });
    vi.stubGlobal("fetch", fetch);
    const { supportCatalog } = await import("./catalog-server");
    const { programs } = await supportCatalog();
    const hosts = fetch.mock.calls.map(([url]) => new URL(url).hostname);
    expect(hosts.filter(host => host === "www.sbiz24.kr")).toHaveLength(3);
    expect(hosts.filter(host => host !== "www.sbiz24.kr").sort()).toEqual([
      "api.odcloud.kr", "api.odcloud.kr", "apis.data.go.kr", "apis.data.go.kr", "apis.data.go.kr", "apis.data.go.kr", "fanfandaero.kr", "www.kocca.kr",
    ]);
    expect(programs.find(p => p.id === 300000614)).toMatchObject({
      region: "대전", target: "소상공인", url: "https://www.sbiz24.kr/#/pbanc/614",
    });
    expect(programs.find(p => p.id === 200180002)).toMatchObject({ region: "광주 · 전남", benefit: "사업비 지원", stage: "도약" });
    expect(programs.find(p => p.id === 200180001)?.name).toBe("공고 1");
    expect(programs.find(p => p.id === 200170001)).toMatchObject({ name: "지난 공고 170001", end: expect.stringMatching(/^20260131/) });
    expect(programs.find(p => p.id === 200170002)).toBeUndefined();
    expect(JSON.stringify(programs)).not.toContain(KEY);
  });

  it("실패하면 어제 묶음을 그대로 두고, 오류 문구에 키를 남기지 않는다", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw Error("bad key " + KEY); }));
    const { refreshSupportFeed } = await import("./catalog-server");
    const result = await refreshSupportFeed();
    expect(result.ok).toBe(false);
    expect(JSON.stringify(result)).not.toContain(KEY);
    expect(saved).toBeNull();
  });

  it("공공 API 키 없이도 정상 게시판의 공고를 보관하고 나머지 오류를 따로 기록한다", async () => {
    vi.stubEnv("SUPPORT_PUBLIC_FEEDS","on");
    vi.stubEnv("BIZINFO_API_KEY","");
    vi.stubGlobal("fetch",vi.fn(async (url:string)=>{
      if (url.endsWith("/94")) return new Response('<a class="list_text_title" href="?idx=123">여성벤처기업 모집</a>');
      if (url.endsWith("idx=123")) return new Response('<div class="board_txt_area fr-view">모집기간 2026.12.01 ~ 2026.12.31</div>');
      throw Error("offline");
    }));
    const { refreshSupportFeed } = await import("./catalog-server");
    const result=await refreshSupportFeed(Date.parse("2026-12-21T01:00:00Z"));
    expect(result).toMatchObject({ok:true,added:1,report:{kovwa:{ok:true,count:1},seis:{ok:false}}});
    expect(saved?.items[0].name).toBe("여성벤처기업 모집");
  });

  it("K-Startup 공고를 전체 수만큼 끝까지 받고, 공고문은 내려받지 않는다", async () => {
    vi.stubEnv("BIZINFO_API_KEY", "");
    vi.stubEnv("KSTARTUP_API_KEY", encodeURIComponent("a+b/c=="));
    const urls: URL[] = [];
    vi.stubGlobal("fetch", vi.fn(async (raw: string) => {
      const url = new URL(raw), page = Number(url.searchParams.get("page"));
      urls.push(url);
      return Response.json({ page, matchCount: 3, data: (page === 1 ? [1, 2] : page === 2 ? [3] : []).map(n => ({ pbanc_sn: 190000 + n, biz_pbanc_nm: "시험 공고 " + n, pbanc_ntrp_nm: "광진구청장", supt_regin: "서울",
        pbanc_rcpt_bgng_dt: "20270101", pbanc_rcpt_end_dt: "20270131" })) });
    }));
    const { refreshSupportFeed } = await import("./catalog-server");
    expect(await refreshSupportFeed(Date.UTC(2027, 0, 4))).toMatchObject({ ok: true, added: 3, report: { kstartup: { ok: true, count: 3 } } });
    expect(urls).toHaveLength(2);
    expect(saved?.items.map(p => [p.id, p.name, p.host, p.district]).sort()).toEqual([1, 2, 3].map(n => [200_190_000 + n, "시험 공고 " + n, "광진구청", "광진구"]));
    expect(urls[0].pathname).toBe("/B552735/kisedKstartupService02/getAnnouncementInformation02");
    expect(urls[0].searchParams.get("serviceKey")).toBe("a+b/c==");
  });

  it("K-Startup 키가 틀리면 0건 성공이 아니라 실패로 남긴다", async () => {
    vi.stubEnv("BIZINFO_API_KEY", "");
    vi.stubEnv("KSTARTUP_API_KEY", KEY);
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({}, { status: 401 })));
    const { refreshSupportFeed } = await import("./catalog-server");
    expect(await refreshSupportFeed()).toMatchObject({ ok: false, report: { kstartup: { ok: false, error: "인증키 확인 필요" } } });
    expect(saved).toBeNull();
  });

  it("공개 게시판을 끄고 키도 없으면 아무것도 부르지 않는다", async () => {
    vi.stubEnv("BIZINFO_API_KEY", "");
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const { refreshSupportFeed } = await import("./catalog-server");
    expect(await refreshSupportFeed()).toMatchObject({ ok: false, reason: "no keys" });
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("수집에서 카드 요약까지", () => {
  beforeEach(() => {
    vi.stubEnv("SUPPORT_PUBLIC_FEEDS","off");
    saved = null;
    vi.stubEnv("BIZINFO_API_KEY", KEY);
    vi.stubEnv("KSTARTUP_API_KEY", "");
    vi.stubEnv("ANTHROPIC_API_KEY", "test-only");
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.useRealTimers(); });

  it("수집일만 바뀌면 재사용하고 자격이나 금액이 바뀐 공고만 다시 분석한다", async () => {
    const first = { ...item, bsnsSumryCn: "시제품 제작 지원 / 기업당 최대 500만 원 지원 / 자부담 20%" };
    const other = { ...item, pblancId: "PBLN_000000000199998", pblancUrl: item.pblancUrl.replace("199999", "199998"),
      bsnsSumryCn: "시제품 제작 지원 / 기업당 최대 300만 원 지원" };
    const batches: number[][] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      if (url.includes("bizinfo.go.kr")) return Response.json({ jsonArray: [first, other] });
      expect(url).toBe("https://api.anthropic.com/v1/messages");
      const input = JSON.parse(JSON.parse(String(init.body)).messages[0].content);
      expect(input[0]).not.toHaveProperty("contact");
      batches.push(input.map((p: {id:number}) => p.id));
      const notices = input.map((p: {id:number; benefit:string; target:string}) => ({
        id: p.id, items: ["시제품 제작"], amounts: [p.benefit.split(" / ")[1]],
        contribution: ["자부담 20%"], eligibility: [p.target],
      }));
      return Response.json({ stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify({ notices }) }] });
    }));
    const { refreshSupportFeed, supportCatalog } = await import("./catalog-server");
    const now = Date.UTC(2027, 0, 4);
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(now);
    await Promise.all([refreshSupportFeed(now), refreshSupportFeed(now)]);
    expect(batches).toEqual([[100199999,100199998]]);
    await refreshSupportFeed(now + 86400000);
    expect(batches).toHaveLength(1);
    expect(saved?.items[1].highlights?.contribution).toEqual([]);
    expect(saved?.items[0].highlights?.contribution).toEqual(["자부담 20%"]);
    first.bsnsSumryCn = first.bsnsSumryCn.replace("500", "800");
    await refreshSupportFeed(now + 2*86400000);
    first.trgetNm = "창업 3년 이내 기업";
    await refreshSupportFeed(now + 3*86400000);
    const entry = (await supportCatalog()).programs.find(p => p.id === 100199999);
    expect(entry?.highlights).toMatchObject({ items: ["시제품 제작"], terms: ["기업당 최대 800만 원 지원"],
      contribution: ["자부담 20%"], eligibility: ["창업 3년 이내 기업"] });
    expect(entry).not.toHaveProperty("pendingSince");
    expect(batches).toEqual([[100199999,100199998],[100199999],[100199999]]);
  });

  it("Claude 장애 중에도 원문을 남기고 다음 수집 때 미완료 건을 처리한다", async () => {
    let failed = true;
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (url.includes("bizinfo.go.kr")) return Response.json({ jsonArray: [item] });
      if (failed) return new Response("temporarily unavailable", { status: 429 });
      return Response.json({ stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify({
        notices: [{ id: 100199999, items: [], amounts: [], contribution: [], eligibility: ["중소기업"] }],
      }) }] });
    }));
    const { refreshSupportFeed } = await import("./catalog-server");
    const now = Date.UTC(2027, 0, 4);
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(now);
    await refreshSupportFeed(now);
    expect(saved?.items[0].pendingSince).toBe("20270104");
    expect(saved?.report.claude).toMatchObject({ ok: false, pending: 1 });
    failed = false;
    await refreshSupportFeed(now + 86400000);
    expect(saved?.items[0].pendingSince).toBeUndefined();
    expect(saved?.items[0].highlights?.eligibility).toEqual(["중소기업"]);
  });
});
