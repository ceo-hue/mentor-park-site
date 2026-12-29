import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ record: vi.fn(), list: vi.fn(), posts: vi.fn(), visitor: "abcdefghijklmnop" as string | undefined }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => mocks.visitor ? { value: mocks.visitor } : undefined }) }));
vi.mock("@/lib/mentoring/store", () => ({ getStore: () => ({ recordView: mocks.record, listViews: mocks.list }), mentorsReady: async () => {}, missingTable: (e: unknown) => /PGRST205/.test(String(e)) }));
vi.mock("@/lib/site/settings", () => ({ siteSettings: async () => ({}) }));
vi.mock("@/lib/site/custom-events", () => ({ findEventIn: (slug: string) => slug === "open" || slug === "closed" ? { slug } : undefined }));
vi.mock("@/lib/site/overrides", () => ({ eventHidden: (slug: string) => slug === "closed", mentorHidden: () => false }));
vi.mock("@/lib/support/catalog-server", () => ({ supportCatalog: async () => ({ programs: [{ id: 12 }] }) }));
vi.mock("@/lib/talk/store", () => ({ talkStore: () => ({ posts: mocks.posts }) }));
import { viewItem, viewWords } from "@/lib/site/views";
import { GET, POST } from "./route";

const send = (body: unknown, headers: Record<string, string> = {}) => POST(new Request("http://localhost/onair/views", {
  method: "POST", body: JSON.stringify(body), headers: { host: "localhost", origin: "http://localhost", "user-agent": "Mozilla/5.0 Chrome/140", ...headers } }));

describe("조회수", () => {
  beforeEach(() => {
    mocks.record.mockReset().mockResolvedValue(7); mocks.list.mockReset(); mocks.posts.mockReset().mockResolvedValue([]); mocks.visitor = "abcdefghijklmnop";
  });
  it("공개된 콘텐츠를 열면 지금까지의 수를 돌려준다", async () => {
    expect(await (await send({ i: "support:12" })).json()).toEqual({ views: 7 });
    await send({ i: "event:open" }); await send({ i: "event:record-3" });
    mocks.posts.mockResolvedValue([{}]); await send({ i: "talk:abcdefgh1234" });
    expect(mocks.record.mock.calls.map(c => c[0])).toEqual(["support:12", "event:open", "event:record-3", "talk:abcdefgh1234"]);
  });
  it("방문자 번호를 그대로 남기지 않고, 같은 사람과 콘텐츠는 같은 표시가 된다", async () => {
    await send({ i: "support:12" }); await send({ i: "support:12" }); await send({ i: "event:open" });
    mocks.visitor = "qrstuvwxyzabcdef"; await send({ i: "support:12" });
    const marks = mocks.record.mock.calls.map(c => c[1]);
    expect(marks[0]).toBe(marks[1]);
    expect(new Set(marks).size).toBe(3);
    for (const m of marks) expect(m).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
  it("없거나 숨긴 콘텐츠, 다른 사이트, 로봇, 번호 없는 브라우저는 세지 않는다", async () => {
    expect((await send({ i: "support:999" })).status).toBe(404);
    expect((await send({ i: "event:closed" })).status).toBe(404);
    expect((await send({ i: "talk:deletedpost1" })).status).toBe(404);
    expect((await send({ i: "support:12 or 1=1" })).status).toBe(400);
    expect((await send({ i: "support:12" }, { origin: "https://example.com" })).status).toBe(403);
    await send({ i: "support:12" }, { "user-agent": "Googlebot/2.1" });
    mocks.visitor = undefined; await send({ i: "support:12" });
    expect(mocks.record).not.toHaveBeenCalled();
  });
  it("표가 없으면 503을 주어 화면이 조회수를 보이지 않는다", async () => {
    mocks.list.mockRejectedValue(new Error("PGRST205")); mocks.record.mockRejectedValue(new Error("PGRST202"));
    expect((await GET()).status).toBe(503);
    expect((await send({ i: "support:12" })).status).toBe(503);
  });
  it("번호와 숫자의 모양", () => {
    expect(viewItem("mentor:kim-a")).toEqual({ kind: "mentor", id: "kim-a" });
    for (const bad of ["investor:abc", "other:1", "talk:", "talk:a:b", 3, null]) expect(viewItem(bad)).toBeNull();
    expect([0, 1234, 9999, 12_345].map(viewWords)).toEqual(["0", "1,234", "9,999", "1.2만"]);
  });
});
