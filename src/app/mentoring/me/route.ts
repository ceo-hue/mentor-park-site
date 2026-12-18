import { memberSession, MEMBER_LABEL } from "@/lib/mentoring/member";

/**
 * 지금 로그인한 회원 (화면 위쪽 버튼·워크스페이스 띠가 읽는다).
 * 로그인 쿠키가 /mentoring 경로에만 있어서 이 주소도 /mentoring 아래에 둔다.
 */
export async function GET() {
  const session = await memberSession().catch(() => null);
  // 이메일은 본인에게만 돌려준다 (이름이 없을 때 대신 보여 준다)
  const body = session ? { ...session.member, label: MEMBER_LABEL[session.member.role], email: session.email ?? "" } : null;
  return Response.json(body, { headers: { "Cache-Control": "private, no-store" } });
}
