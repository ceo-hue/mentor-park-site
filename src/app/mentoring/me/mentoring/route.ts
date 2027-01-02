import { companySession } from "@/lib/mentoring/company-access";
import { myMentoring } from "@/lib/mentoring/my-mentoring";
import { getStore, mentorsReady } from "@/lib/mentoring/store";

export const dynamic = "force-dynamic";

function reply(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store", Vary: "Cookie" } });
}

/** 로그인한 참가자 본인의 멘토링과 멘토링 일지 */
export async function GET() {
  try {
    const email = await companySession();
    if (!email) return reply({ error: "login" }, 401);
    const store = getStore();
    if (!store) return reply({ error: "storage" }, 503);
    await mentorsReady();
    return reply({ mentoring: await myMentoring(store, email) });
  } catch (error) {
    console.error("[my mentoring]", error);
    return reply({ error: "load" }, 503);
  }
}
