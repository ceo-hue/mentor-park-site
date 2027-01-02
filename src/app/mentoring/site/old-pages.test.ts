import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import nextConfig from "../../../../next.config";
import sitemap from "@/app/sitemap";
import { oldPages } from "./old-pages";

const access = vi.hoisted(() => ({ value: null as unknown }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/mentoring/auth", () => ({ siteAdminAccess: async () => access.value, managementAccess: async () => access.value }));
vi.mock("next/navigation", async (load) => ({
  ...(await load<typeof import("next/navigation")>()),
  redirect: (to: string) => { throw new Error("redirect " + to); },
  notFound: () => { throw new Error("not found"); },
}));
// 화면 자체는 브라우저에서 확인한다. 여기서는 누구에게 열리는지만 본다
for (const file of ["@/motion/orbit/OrbitSite", "@/app/classic/Classic", "@/app/support/Universe", "@/app/support/SupportBrain", "@/app/universe/project-design/Project", "@/app/universe/World", "@/app/pmf/idea/Idea"])
  vi.doMock(file, () => ({ default: () => null }));

const { default: OldPageView } = await import("@/app/(space)/mentoring/site/old/[...page]/page");
const open = (...page: string[]) => OldPageView({ params: Promise.resolve({ page }), searchParams: Promise.resolve({}) });

describe("쓰지 않는 페이지", () => {
  beforeEach(() => { access.value = null; });

  it("사이트 관리자가 아니면 모두 사이트 관리 로그인으로 보낸다", async () => {
    for (const id of [...Object.keys(oldPages), "idea/abc", "none"])
      await expect(open(...id.split("/")), id).rejects.toThrow("redirect /mentoring/site");
  });

  it("사이트 관리자에게는 목록의 페이지만 연다", async () => {
    access.value = { role: "admin" };
    for (const id of Object.keys(oldPages)) expect(await open(id), id).toBeTruthy();
    expect(await open("idea", "abc")).toBeTruthy();
    for (const page of [["none"], ["home", "x"], ["toString"], ["idea", "a", "b"]]) await expect(open(...page)).rejects.toThrow("not found");
  });

  it("예전 주소는 모두 광장으로 돌리고, 검색 엔진 목록에서도 뺀다", async () => {
    const moved = await nextConfig.redirects!();
    const target = (from: string) => moved.find((r) => r.source === from || (r.source.endsWith("/:path*") && from.startsWith(r.source.slice(0, -6))))?.destination;
    const listed = (await sitemap()).map((p) => new URL(p.url).pathname);
    for (const { was } of Object.values(oldPages)) {
      expect(target(was), was).toMatch(/^\/(\?tab=(mentor|event|support(&group=investors)?)|mentoring\/inquiry)?$/);
      expect(listed).not.toContain(was);
    }
    expect(target("/support/spaces")).toBe("/?tab=support&group=spaces");
  });

  it("공개 화면의 코드에는 예전 주소로 가는 링크가 없다", () => {
    const root = path.join(process.cwd(), "src");
    const dead = /["'`](\/about|\/classic|\/universe(\/(mentor|event|pmf|support|project))?|\/support(\/(investors|semas|fanfandaero|kocca|msit|spaces))?|\/pmf(\/[^"'`]*)?|\/\?tab=pmf)([?#][^"'`]*)?["'`]/;
    // 주소를 정리하는 곳, 개발 서버에서만 열리는 미리보기, 예전 PMF 기록(광장으로 돌아간다)은 뺀다
    const names = /(old-pages|format|hierarchy|RouteMotion|me[\\/]plaza[\\/]workspace|\.test)\.tsx?$|^app[\\/]preview[\\/]/;
    const bad = readdirSync(root, { recursive: true, encoding: "utf8" })
      .filter((f) => /\.tsx?$/.test(f) && !names.test(f))
      .flatMap((f) => readFileSync(path.join(root, f), "utf8").split("\n").filter((l) => dead.test(l) && !/^\s*import|from "/.test(l)).map((l) => f + ": " + l.trim()));
    expect(bad).toEqual([]);
  });
});
