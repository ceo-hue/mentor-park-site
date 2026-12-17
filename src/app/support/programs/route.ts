import { supportCatalog } from "@/lib/support/catalog-server";

/** 지원사업 전체 목록: 기본 목록 + 매일 자동 수집한 공고 (지원사업 검색과 광장이 읽는다) */
export const dynamic = "force-dynamic";

export async function GET() {
  const { programs, updated } = await supportCatalog();
  return Response.json(programs, {
    headers: {
      "Cache-Control": "public, max-age=300, s-maxage=600, stale-while-revalidate=86400",
      ...(updated ? { "X-Feed-Updated": updated } : {}),
    },
  });
}
