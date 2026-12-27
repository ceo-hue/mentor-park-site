import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ record: vi.fn(), cookies: vi.fn() }));
vi.mock("next/server", () => ({ after: (run: () => unknown) => run() }));
vi.mock("next/headers", () => ({ cookies: mocks.cookies }));
vi.mock("@/lib/mentoring/store", () => ({ getStore: () => ({ recordSearch: mocks.record }), missingTable: () => false }));
import { POST } from "./route";

const send = (body: unknown, headers: Record<string, string> = {}) => POST(new Request("http://localhost/support/searches", {
  method: "POST", body: JSON.stringify(body), headers: { host: "localhost", origin: "http://localhost", "user-agent": "Mozilla/5.0 Chrome/140", "x-forwarded-for": "203.0.113.7", ...headers } }));

describe("검색어 받기", () => {
  beforeEach(() => { mocks.record.mockReset(); mocks.record.mockResolvedValue(undefined); });
  it("검색어와 결과 수만 저장하고 쿠키를 건드리지 않는다", async () => {
    const response = await send({ w: " 한양대 ", n: 5, who: "someone@example.com" }, { cookie: "op_vid=abcdefghijklmnop" });
    expect(response.status).toBe(204);
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(mocks.record.mock.calls).toEqual([["한양대", 5]]);
    expect(mocks.cookies).not.toHaveBeenCalled();
  });
  it("다른 사이트, 로봇, 연락처, 잘못된 건수는 저장하지 않는다", async () => {
    await send({ w: "한양대", n: 5 }, { origin: "https://example.com" });
    await send({ w: "한양대", n: 5 }, { "sec-fetch-site": "cross-site" });
    await send({ w: "한양대", n: 5 }, { "user-agent": "Googlebot/2.1" });
    await send({ w: "010-1234-5678", n: 0 });
    await send({ w: "한양대", n: -1 });
    await send({ w: "한양대" });
    expect(mocks.record).not.toHaveBeenCalled();
  });
  it("저장하지 못해도 응답은 그대로다", async () => {
    mocks.record.mockRejectedValue(new Error("PGRST202 Could not find the function"));
    expect((await send({ w: "한양대", n: 5 })).status).toBe(204);
  });
});
