import { beforeEach, describe, expect, it, vi } from "vitest";
import { drafts } from "./old-pages";

const access = vi.hoisted(() => ({ value: null as unknown }));
const plaza = vi.hoisted(() => vi.fn(async () => ({})));
vi.mock("@/lib/mentoring/auth", () => ({ siteAdminAccess: async () => access.value }));
vi.mock("@/lib/site/onair", () => ({ plaza }));
vi.mock("@/app/onair/planet/Planet", () => ({ default: () => null }));
vi.mock("next/navigation", async (load) => ({
  ...(await load<typeof import("next/navigation")>()),
  redirect: (to: string) => { throw new Error("redirect " + to); },
}));

const { default: PlanetDraft, metadata } = await import("@/app/(space)/mentoring/site/planet/page");

describe("행성 디자인", () => {
  beforeEach(() => { access.value = null; plaza.mockClear(); });

  it("사이트 관리자가 아니면 자료를 읽지 않고 사이트 관리 로그인으로 보낸다", async () => {
    await expect(PlanetDraft()).rejects.toThrow("redirect /mentoring/site");
    expect(plaza).not.toHaveBeenCalled();
  });
  it("사이트 관리자에게는 열고, 검색에는 나오지 않는다", async () => {
    access.value = { role: "admin" };
    expect(await PlanetDraft()).toBeTruthy();
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });
  it("개발 페이지의 시안 목록에 있다", () => { expect(drafts.map(([, href]) => href)).toContain("/mentoring/site/planet"); });
});
