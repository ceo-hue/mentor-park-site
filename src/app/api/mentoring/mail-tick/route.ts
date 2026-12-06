import { runMailTick } from "@/lib/mentoring/mailWorker";

/**
 * 예약 메일 발송: Supabase(pg_cron)가 5분마다 부른다.
 * 때가 된 메일만 보내므로 누가 불러도 일찍 나가는 메일은 없다. 결과는 개수만 돌려준다.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function tick(request: Request) {
  const result = await runMailTick(new URL(request.url).origin);
  return Response.json(result, { headers: { "Cache-Control": "no-store" } });
}

export const GET = tick;
export const POST = tick;
