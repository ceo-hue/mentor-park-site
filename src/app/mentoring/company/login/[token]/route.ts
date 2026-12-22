import { memberDestination } from "@/lib/mentoring/return-path";
import { companyLinkEmail, setCompanySession } from "@/lib/mentoring/company-access";

export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const email = companyLinkEmail((await params).token);
  if (!email) return Response.redirect(memberDestination(request,true),303);
  await setCompanySession(email);
  return Response.redirect(memberDestination(request), 303);
}
