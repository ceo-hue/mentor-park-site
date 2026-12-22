import { returnPath, memberDestination } from "@/lib/mentoring/return-path";
import { clearAdminCookie, mentorFromMailLink, setMentorMailSession } from "@/lib/mentoring/auth";

export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const next = new URL(request.url).searchParams.get("next");
  const destination = returnPath(next);
  const mentor = await mentorFromMailLink((await params).token);
  if (!mentor) {
    if (destination) return Response.redirect(memberDestination(request,true),303);
    const back = new URL("/mentoring/admin", request.url);
    back.searchParams.set("link", "expired");
    return Response.redirect(back, 303);
  }
  await setMentorMailSession(mentor);
  await clearAdminCookie();
  if (destination) return Response.redirect(new URL(destination,request.url),303);
  // 기존 멘토 관리 안내 메일의 문의함 링크도 유지한다.
  const to = new URL("/mentoring/admin", request.url);
  if (next?.startsWith("/mentoring/admin?")) to.search = new URL(next, request.url).search;
  return Response.redirect(to,303);
}
