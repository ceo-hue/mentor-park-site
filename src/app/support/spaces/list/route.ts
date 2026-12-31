import { spaceList } from "@/lib/support/spaces";

/** 광장의 창업 공간 목록 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  try {
    const items = await spaceList();
    // 호실을 아직 받지 못했으면 곧 다시 물어본다
    const full = items.some(b => b.rent !== undefined);
    return Response.json(items, { headers: { "Cache-Control": `public, max-age=300, s-maxage=${full ? 3600 : 600}, stale-while-revalidate=86400` } });
  } catch {
    return new Response(null, { status: 503 });
  }
}
