import { refreshSupportFeed } from "@/lib/support/catalog-server";

/**
 * 정부지원사업 자동 갱신: Vercel Cron이 매일 새벽 6시(한국 시간)에 부른다.
 * Claude 자동 분석이 켜진 환경은 반드시 예약 실행용 인증을 거친다.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret && (process.env.NODE_ENV==="production" || process.env.ANTHROPIC_API_KEY?.trim())) {
    return Response.json({ ok: false, reason: "missing cron secret" }, { status: 503 });
  }
  if (secret && request.headers.get("authorization") !== "Bearer " + secret) {
    return Response.json({ ok: false }, { status: 401 });
  }
  const result = await refreshSupportFeed().catch(() => ({ ok: false, reason: "error" }));
  return Response.json(result, { status: result.ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
