import { currentMember, MEMBER_LABEL } from "@/lib/mentoring/member";

/**
 * 지금 로그인한 회원 (화면 위쪽 버튼·워크스페이스 띠가 읽는다).
 * 로그인 쿠키가 /mentoring 경로에만 있어서 이 주소도 /mentoring 아래에 둔다.
 */
export async function GET() {
  const member = await currentMember().catch(() => null);
  const body = member ? { ...member, label: MEMBER_LABEL[member.role] } : null;
  return Response.json(body, { headers: { "Cache-Control": "private, no-store" } });
}
