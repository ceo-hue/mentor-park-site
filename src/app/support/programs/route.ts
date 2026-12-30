import institutions from "../../../../public/support/institutions.json";
import investors from "../../../../public/support/investors.json";
import { agencyPrograms } from "../investors/agencyPrograms";
import { seatsOf } from "../investors/seats";
import type { Institution } from "../institutions/institutions";
import { koreaMinute } from "../catalog";
import { supportCatalog } from "@/lib/support/catalog-server";

/** 지원사업 전체 목록: 기본 목록 + 매일 자동 수집한 공고 (지원사업 검색과 광장이 읽는다) */
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const view = new URL(request.url).searchParams.get("view");
  // 투자사의 자리: 배포할 때만 바뀐다
  if (view==="seats") {
    return Response.json(seatsOf(investors.firms, institutions.institutions as Institution[]), {
      headers: { "Cache-Control": "public, max-age=3600" },
    });
  }
  const { programs, updated } = await supportCatalog();
  if (view==="investors") {
    return Response.json(agencyPrograms(investors.firms, programs, koreaMinute()), {
      headers: { "Cache-Control": "public, max-age=60" },
    });
  }
  return Response.json(programs, {
    headers: {
      "Cache-Control": "public, max-age=300, s-maxage=600, stale-while-revalidate=86400",
      ...(updated ? { "X-Feed-Updated": updated } : {}),
    },
  });
}
