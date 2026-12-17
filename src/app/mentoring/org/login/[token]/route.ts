import { orgLinkEmail, setOrgSession } from "@/lib/mentoring/org-access";

/** 메일의 기관 로그인 링크: 맞으면 30일 동안 로그인해 두고 기관 워크스페이스로 보낸다 */
export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const email = orgLinkEmail((await params).token);
  if (!email) return Response.redirect(new URL("/mentoring/login?expired=1", request.url), 303);
  await setOrgSession(email);
  return Response.redirect(new URL("/mentoring/org", request.url), 303);
}
