import { readFile } from "node:fs/promises";
import path from "node:path";
import { siteAdminAccess } from "@/lib/mentoring/auth";

export const dynamic = "force-dynamic";

const ROOT = path.join(process.cwd(), "assets", "dive-preview");
const TYPES: Record<string, string> = {
  html: "text/html; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
  svg: "image/svg+xml",
  webp: "image/webp",
  jpg: "image/jpeg",
  png: "image/png",
};

/**
 * 온에어 광장을 새로 만드는 시안 '새 광장' (/mentoring/site/dive). 사이트 관리자만 열 수 있고, 아니면 사이트 관리 로그인으로 보낸다.
 * 플랫폼 구성 시안은 /mentoring/site/dive/plan/platform.html ('광장 플랫폼'). 그 안의 '이야기' 글은 지어낸 예시다.
 * 화면뿐 아니라 코드와 그림도 모두 이 주소를 거친다 (public에 두면 로그인 없이 열린다).
 * assets/dive-preview는 따로 있는 프로젝트(onair-dive)에서 `npm run site`로 만든 결과라 여기서 고치지 않는다.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ file?: string[] }> }) {
  if (!(await siteAdminAccess())) {
    return new Response(null, { status: 307, headers: { Location: "/mentoring/site" } });
  }
  const { file = ["index.html"] } = await params;
  const type = TYPES[file.at(-1)!.split(".").at(-1)!];
  // 폴더 밖을 가리키는 이름은 받지 않는다
  if (!type || !file.every((part) => /^[\w-][\w.-]*$/.test(part))) return new Response(null, { status: 404 });
  try {
    const body = await readFile(path.join(ROOT, ...file));
    return new Response(new Uint8Array(body), { headers: { "Content-Type": type } });
  } catch {
    return new Response(null, { status: 404 });
  }
}
