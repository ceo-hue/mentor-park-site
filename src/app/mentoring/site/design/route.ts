import { readFile } from "node:fs/promises";
import path from "node:path";
import { siteAdminAccess } from "@/lib/mentoring/auth";

export const dynamic = "force-dynamic";

/**
 * 새 디자인 시안 (/mentoring/site/design). 사이트 관리자만 열 수 있고, 아니면 사이트 관리 로그인으로 보낸다.
 * 화면은 assets/design-preview에 있다 (public에 두면 로그인 없이 열린다).
 * 모형과 그림은 응답 한도(4.5MB) 때문에 public/design-preview에 따로 둔다.
 */
export async function GET() {
  if (!(await siteAdminAccess())) {
    return new Response(null, { status: 307, headers: { Location: "/mentoring/site" } });
  }
  const html = await readFile(path.join(process.cwd(), "assets", "design-preview", "index.html"));
  return new Response(new Uint8Array(html), { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
