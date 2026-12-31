import { msitFeed } from "@/lib/support/msit";

export const dynamic = "force-dynamic";

export async function GET() {
  const { records, at, complete } = await msitFeed();
  const ok = complete && !!at && Date.now() - at < 90 * 60_000;
  const boards = [{ board: "msit", count: records.length, checkedAt: at ? new Date(at).toISOString() : null }];
  return Response.json({ ok, boards }, { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
