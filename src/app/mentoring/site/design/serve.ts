import { readFile } from "node:fs/promises";
import path from "node:path";
import { siteAdminAccess } from "@/lib/mentoring/auth";

/**
 * 새 디자인 시안. 사이트 관리자만 열 수 있고, 아니면 사이트 관리 로그인으로 보낸다.
 * 화면은 assets/design-preview에 있다 (public에 두면 로그인 없이 열린다).
 * 사진과 영상은 응답 한도(4.5MB) 때문에 public/design-preview에 따로 둔다.
 */
export async function serveDesign(file: "index.html" | "map.html" | "home.html") {
  if (!(await siteAdminAccess())) {
    return new Response(null, { status: 307, headers: { Location: "/mentoring/site" } });
  }
  const html = await readFile(path.join(process.cwd(), "assets", "design-preview", file));
  return new Response(new Uint8Array(html), { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
