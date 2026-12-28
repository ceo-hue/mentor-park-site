import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const access = vi.hoisted(() => ({ value: null as unknown }));
vi.mock("@/lib/mentoring/auth", () => ({ siteAdminAccess: async () => access.value }));

import { GET } from "./[[...file]]/route";

const root = path.join(process.cwd(), "assets", "dive-preview");
const open = (...file: string[]) =>
  GET(new Request("http://localhost/mentoring/site/dive"), { params: Promise.resolve(file.length ? { file } : {}) });
const files = readdirSync(root, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => path.relative(root, path.join(entry.parentPath, entry.name)).split(path.sep));

describe("새 광장 시안", () => {
  beforeEach(() => {
    access.value = null;
  });

  it("사이트 관리자가 아니면 화면도 파일도 내용 없이 로그인으로 보낸다", async () => {
    for (const file of [[], ...files]) {
      const res = await open(...file);
      expect(res.status, file.join("/")).toBe(307);
      expect(res.headers.get("location")).toBe("/mentoring/site");
      expect(await res.text()).toBe("");
    }
  });

  it("사이트 관리자에게는 화면과 화면이 부르는 파일을 모두 보여 준다", async () => {
    access.value = { role: "admin" };
    const res = await open();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/html");
    const html = await res.text();
    expect(html.slice(0, 15).toLowerCase()).toBe("<!doctype html>");
    const names = [...html.matchAll(/(?:src|href)="\/mentoring\/site\/dive\/([^"]+)"/g)].map((m) => m[1].split("/"));
    expect(names.length).toBeGreaterThan(3);
    for (const file of [...names, ...files]) expect((await open(...file)).status, file.join("/")).toBe(200);
    // 배포 서버의 응답 한도(4.5MB)보다 넉넉히 작아야 한다
    for (const file of files) expect(statSync(path.join(root, ...file)).size).toBeLessThan(4_000_000);
  });

  it("광장 플랫폼 시안도 관리자에게만 열리고, 부르는 파일이 모두 있다", async () => {
    const page = ["plan", "platform.html"];
    expect((await open(...page)).status).toBe(307);
    access.value = { role: "admin" };
    const res = await open(...page);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('content="noindex"');
    const names = [...html.matchAll(/(?:src|href)="\/mentoring\/site\/dive\/([^"]+)"/g)].map((m) => m[1].split("/"));
    expect(names.length).toBeGreaterThan(3);
    for (const file of names) expect((await open(...file)).status, file.join("/")).toBe(200);
  });

  it("폴더 밖의 파일과 없는 파일은 열리지 않는다", async () => {
    access.value = { role: "admin" };
    for (const file of [["..", "design-preview", "index.html"], ["..\\design-preview\\index.html"], ["assets", "..", "..", "x.html"], ["none.js"], ["assets"]]) {
      expect((await open(...file)).status, file.join("/")).toBe(404);
    }
  });

  it("휴대전화 번호 · 이메일 · 비공개 멘토가 들어 있지 않고, 로그인 없이 열리는 곳에 두지 않는다", () => {
    for (const file of files.filter((f) => /\.(html|js|css)$/.test(f.at(-1)!))) {
      const text = readFileSync(path.join(root, ...file), "utf8");
      expect(text).not.toMatch(/(?<![\d.])01[016789][-. )]?\d{3,4}[-. ]?\d{4}(?!\d)/);
      expect(text).not.toMatch(/[\w.+-]+@[\w-]+\.(?:com|net|org|kr|io)\b/i);
      expect(text).not.toContain("kim-yongjae");
    }
    expect(existsSync(path.join(process.cwd(), "public", "dive-preview"))).toBe(false);
  });
});
