import { after } from "next/server";
import { getStore, missingTable } from "@/lib/mentoring/store";
import { clientIp, rateLimiter } from "@/lib/site/rate-limit";
import { isBot } from "@/lib/site/visits";
import { cleanWords } from "@/lib/support/searches";

/**
 * 지원사업 검색 기록. 검색어와 결과 수만 받는다 (lib/support/searches.ts).
 * 쿠키를 읽지도 두지도 않는다. 주소(IP)는 너무 잦은 요청을 거를 때 이 메모리에서만 잠깐 쓴다.
 */
export const dynamic = "force-dynamic";

const done = () => new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
const over = rateLimiter(60_000);
/** 같은 주소에서 1분에: 행사장처럼 여러 사람이 한 주소를 써도 걸리지 않을 만큼 */
const MAX_PER_IP = 200;

export async function POST(request: Request) {
  if (isBot(request.headers.get("user-agent"))) return done();
  const site = request.headers.get("sec-fetch-site"), origin = request.headers.get("origin");
  if (site && site !== "same-origin") return done();
  if (origin) {
    try { if (new URL(origin).host !== request.headers.get("host")) return done(); } catch { return done(); }
  }
  let body: { w?: unknown; n?: unknown } | null = null;
  try { body = JSON.parse((await request.text()).slice(0, 500)); } catch { return done(); }
  const words = cleanWords(body?.w), found = body?.n, store = getStore();
  if (!words || !store || typeof found !== "number" || !Number.isInteger(found) || found < 0 || found > 100_000) return done();
  if (over(clientIp(request.headers), MAX_PER_IP)) return done();
  after(async () => {
    try { await store.recordSearch(words, found); }
    // 표를 만들기 전(support_searches.sql 실행 전)에는 조용히 넘어간다
    catch (e) { if (!missingTable(e) && !(e instanceof Error && /PGRST202/.test(e.message))) console.error("[support search]", e); }
  });
  return done();
}
