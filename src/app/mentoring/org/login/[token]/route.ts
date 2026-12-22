import { memberDestination } from "@/lib/mentoring/return-path";
import { orgLinkEmail, setOrgSession } from "@/lib/mentoring/org-access";

export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const email = orgLinkEmail((await params).token);
  if (!email) return Response.redirect(memberDestination(request,true),303);
  await setOrgSession(email);
  return Response.redirect(memberDestination(request), 303);
}
