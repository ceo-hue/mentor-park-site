import { refreshSupportFeed } from "@/lib/support/catalog-server";

/**
 * 정부지원사업 자동 갱신: Vercel Cron이 매일 새벽 6시(한국 시간)에 부른다.
 * CRON_SECRET이 있으면 그 값을 가진 요청만 받는다. 없어도 하루 한 번만 바깥 API를 부른다.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get("authorization") !== "Bearer " + secret) {
    return Response.json({ ok: false }, { status: 401 });
  }
  const result = await refreshSupportFeed().catch(() => ({ ok: false, reason: "error" }));
  return Response.json(result, { status: result.ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
