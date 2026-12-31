import { fanfanFeed } from "@/lib/support/fanfandaero";

export const dynamic = "force-dynamic";

export async function GET() {
  const { at, count, archiveCount } = await fanfanFeed();
  const ok = !!archiveCount && !!at && Date.now() - at < 90 * 60_000;
  const boards = [{ board: "fanfandaero", count, checkedAt: at ? new Date(at).toISOString() : null }];
  return Response.json({ ok, boards, archiveCount }, {
    status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" },
  });
}
