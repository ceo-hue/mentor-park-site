import { readBoards } from "@/lib/support/sbiz24";

export const dynamic = "force-dynamic";

// 사이트와 같은 시간 단위 캐시를 조회한다. 외부 요청으로 강제 초기화할 수 없다.
export async function GET() {
  const sources = await readBoards();
  const boards = sources.map(({ board, at, notices }) => ({
    board, count: notices.length, checkedAt: at ? new Date(at).toISOString() : null,
  }));
  const ok = sources.every(s => s.at && Date.now() - s.at < 90 * 60_000);
  return Response.json({ ok, boards }, { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
