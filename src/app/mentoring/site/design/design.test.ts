import { existsSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const access = vi.hoisted(() => ({ value: null as unknown }));
vi.mock("@/lib/mentoring/auth", () => ({ siteAdminAccess: async () => access.value }));

import { GET as page } from "./route";
import { GET as map } from "./map/route";
import { GET as home } from "./home/route";

describe("새 디자인 시안", () => {
  beforeEach(() => {
    access.value = null;
  });

  it("사이트 관리자가 아니면 내용 없이 로그인으로 보낸다", async () => {
    for (const get of [page, map, home]) {
      const res = await get();
      expect(res.status).toBe(307);
      expect(res.headers.get("location")).toBe("/mentoring/site");
      expect(await res.text()).toBe("");
    }
  });

  it("사이트 관리자에게는 화면과 지도를 보여 준다", async () => {
    access.value = { role: "admin" };
    for (const get of [page, map, home]) {
      const res = await get();
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toContain("text/html");
      const html = await res.text();
      expect(html.slice(0, 15).toLowerCase()).toBe("<!doctype html>");
      // 배포 서버의 응답 한도(4.5MB)보다 넉넉히 작아야 한다
      expect(Buffer.byteLength(html)).toBeLessThan(4_000_000);
    }
  });

  it("화면이 부르는 사진과 영상이 모두 있다", async () => {
    access.value = { role: "admin" };
    const names = new Set<string>();
    for (const get of [page, map, home]) {
      for (const m of (await (await get()).text()).matchAll(/\/design-preview\/[\w.-]+/g)) names.add(m[0]);
    }
    expect(names.size).toBeGreaterThan(30);
    for (const name of names) expect(existsSync(path.join(process.cwd(), "public", name)), name).toBe(true);
  });

  it("휴대전화 번호 · 이메일 · 비공개 멘토가 들어 있지 않다", async () => {
    access.value = { role: "admin" };
    for (const get of [page, map, home]) {
      const text = (await (await get()).text()).replace(/base64,[A-Za-z0-9+/=]+/g, "");
      expect(text).not.toMatch(/01[016789][-. )]?\d{3,4}[-. ]?\d{4}/);
      expect(text).not.toMatch(/[\w.+-]+@[\w-]+\.[a-z]{2,}/i);
      expect(text).not.toContain("kim-yongjae");
    }
  });
});
