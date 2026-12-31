import { koccaFeed } from "@/lib/support/kocca";

export const dynamic = "force-dynamic";

export async function GET() {
  const feed = await koccaFeed().catch(() => null);
  const ok = !!feed && Date.now() - feed.at < 90 * 60_000;
  const boards = [{ board: "kocca", count: feed?.notices.length, checkedAt: feed ? new Date(feed.at).toISOString() : null }];
  return Response.json({ ok, boards }, { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
