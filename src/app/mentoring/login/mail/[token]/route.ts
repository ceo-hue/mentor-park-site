import { clearAdminCookie, mentorFromMailLink, setMentorMailSession } from "@/lib/mentoring/auth";

/**
 * 멘토 메일 로그인 링크: 맞으면 7일 동안 로그인해 두고 관리페이지(요청이 있으면 문의함)로 보낸다.
 * next는 관리페이지 안쪽 주소만 받는다 (다른 사이트로 보내지 않게)
 */
export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const mentor = await mentorFromMailLink((await params).token);
  if (!mentor) {
    const back = new URL("/mentoring/admin", request.url);
    back.searchParams.set("link", "expired");
    return Response.redirect(back, 303);
  }
  await setMentorMailSession(mentor);
  await clearAdminCookie();
  const to = new URL("/mentoring/admin", request.url);
  const next = new URL(request.url).searchParams.get("next");
  if (next) {
    const wanted = new URL(next, request.url);
    if (wanted.origin === to.origin && wanted.pathname === "/mentoring/admin") to.search = wanted.search;
    // 로그인 화면에서 받은 링크는 나의 우주로
    else if (wanted.origin === to.origin && wanted.pathname === "/universe") return Response.redirect(new URL("/universe", request.url), 303);
  }
  return Response.redirect(to, 303);
}
