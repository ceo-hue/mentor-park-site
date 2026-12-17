import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SupportFeed } from "@/lib/mentoring/stores/shared";

vi.mock("server-only", () => ({}));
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
    saved = null;
    vi.stubEnv("BIZINFO_API_KEY", KEY);
    vi.stubEnv("KSTARTUP_API_KEY", "");
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  it("받아 온 공고를 저장하고, 20시간 안에는 다시 부르지 않는다", async () => {
    const fetch = vi.fn(async () => Response.json({ jsonArray: [item] }));
    vi.stubGlobal("fetch", fetch);
    const { refreshSupportFeed, supportCatalog } = await import("./catalog-server");
    const first = await refreshSupportFeed();
    expect(first).toMatchObject({ ok: true, added: 1, report: { bizinfo: { ok: true, count: 1 } } });
    expect((await supportCatalog()).programs.some(p => p.name === "새 창업 공고")).toBe(true);
    expect(await refreshSupportFeed()).toMatchObject({ ok: true, skipped: true });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("실패하면 어제 묶음을 그대로 두고, 오류 문구에 키를 남기지 않는다", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw Error("bad key " + KEY); }));
    const { refreshSupportFeed } = await import("./catalog-server");
    const result = await refreshSupportFeed();
    expect(result.ok).toBe(false);
    expect(JSON.stringify(result)).not.toContain(KEY);
    expect(saved).toBeNull();
  });

  it("키가 없으면 아무것도 부르지 않는다", async () => {
    vi.stubEnv("BIZINFO_API_KEY", "");
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const { refreshSupportFeed } = await import("./catalog-server");
    expect(await refreshSupportFeed()).toMatchObject({ ok: false, reason: "no keys" });
    expect(fetch).not.toHaveBeenCalled();
  });
});
