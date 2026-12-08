import { managementAccess } from "@/lib/mentoring/auth";

/**
 * 머리 메뉴가 묻는 '관리 화면에 로그인했나'. 로그인 쿠키는 화면 코드가 읽을 수 없으므로 여기서 답한다.
 * 다른 정보는 내주지 않는다.
 */
export async function GET() {
  return Response.json({ signedIn: Boolean(await managementAccess()) }, { headers: { "cache-control": "no-store" } });
}
