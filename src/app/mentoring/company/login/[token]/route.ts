import { companyLinkEmail, setCompanySession } from "@/lib/mentoring/company-access";

/** 메일의 로그인 링크: 맞으면 30일 동안 로그인해 두고 나의 우주로 보낸다 */
export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const email = companyLinkEmail((await params).token);
  const to = new URL("/mentoring/company", request.url);
  if (!email) {
    to.searchParams.set("expired", "1");
    return Response.redirect(to, 303);
  }
  await setCompanySession(email);
  // 로그인하면 나의 우주로
  return Response.redirect(new URL("/universe", request.url), 303);
}
