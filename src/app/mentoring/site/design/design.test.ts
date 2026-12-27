import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const access = vi.hoisted(() => ({ value: null as unknown }));
vi.mock("@/lib/mentoring/auth", () => ({ siteAdminAccess: async () => access.value }));

import { GET } from "./route";

describe("새 디자인 시안", () => {
  beforeEach(() => {
    access.value = null;
  });

  it("사이트 관리자가 아니면 내용 없이 로그인으로 보낸다", async () => {
    const res = await GET();
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("/mentoring/site");
    expect(await res.text()).toBe("");
  });

  it("사이트 관리자에게는 작업대 화면을 보여 준다", async () => {
    access.value = { role: "admin" };
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/html");
    const html = await res.text();
    expect(html.slice(0, 15).toLowerCase()).toBe("<!doctype html>");
    // 배포 서버의 응답 한도(4.5MB)보다 넉넉히 작아야 한다
    expect(Buffer.byteLength(html)).toBeLessThan(4_000_000);
  });

  it("화면이 부르는 모형과 그림이 모두 있고, 쓰지 않는 파일은 남아 있지 않다", async () => {
    access.value = { role: "admin" };
    const html = await (await GET()).text();
    const names = new Set([...html.matchAll(/\/design-preview\/([\w.-]+)/g)].map((m) => m[1]));
    expect(names.size).toBeGreaterThan(5);
    const folder = path.join(process.cwd(), "public", "design-preview");
    for (const name of names) expect(existsSync(path.join(folder, name)), name).toBe(true);
    expect(readdirSync(folder).filter((name) => !names.has(name))).toEqual([]);
  });

  it("휴대전화 번호 · 이메일 · 비공개 멘토가 들어 있지 않다", async () => {
    access.value = { role: "admin" };
    const text = (await (await GET()).text()).replace(/base64,[A-Za-z0-9+/=]+/g, "");
    expect(text).not.toMatch(/01[016789][-. )]?\d{3,4}[-. ]?\d{4}/);
    expect(text).not.toMatch(/[\w.+-]+@[\w-]+\.[a-z]{2,}/i);
    expect(text).not.toContain("kim-yongjae");
  });
});
