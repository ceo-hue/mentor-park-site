import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { findMentor } from "@/content/mentors";
import { getStore, mentorsReady, missingTable } from "@/lib/mentoring/store";
import { findEventIn } from "@/lib/site/custom-events";
import { eventHidden, mentorHidden } from "@/lib/site/overrides";
import { clientIp, rateLimiter, validVisitor, VISITOR_COOKIE } from "@/lib/site/rate-limit";
import { siteSettings } from "@/lib/site/settings";
import { viewItem, type ViewKind } from "@/lib/site/views";
import { isBot } from "@/lib/site/visits";
import { supportCatalog } from "@/lib/support/catalog-server";
import { talkStore } from "@/lib/talk/store";
import investors from "../../../../public/support/investors.json";

/**
 * 콘텐츠 조회수.
 * GET  모든 조회수 {번호: 수} (한 번도 열지 않은 것은 빠진다)
 * POST {i: 번호} 하나를 열었다. 지금까지의 수를 돌려준다
 * 같은 브라우저가 같은 날 다시 열면 세지 않는다. 누가 열었는지는 남기지 않고, 되돌릴 수 없는 표시만 이틀 둔다.
 */
export const dynamic = "force-dynamic";
const reply = (body: unknown, status = 200, cache = "no-store") => Response.json(body, { status, headers: { "Cache-Control": cache } });
/** 표를 만들기 전(content_views.sql 실행 전)에는 조회수를 보이지 않는다 */
const unready = (e: unknown) => missingTable(e) || (e instanceof Error && /PGRST202/.test(e.message));
const over = rateLimiter(60_000);
const MAX_PER_VISITOR = 60, MAX_PER_IP = 1200;
const firms = new Set(investors.firms.map(f => String(f.id)));

export async function GET() {
  const store = getStore();
  if (!store) return reply({ error: "storage" }, 503);
  try { return reply(await store.listViews(), 200, "public, max-age=0, s-maxage=20, stale-while-revalidate=60"); }
  catch (e) {
    if (!unready(e)) console.error("[content views]", e);
    return reply({ error: "load" }, 503);
  }
}

/** 공개된 콘텐츠인가. 없는 번호로 줄이 쌓이지 않게 한다 */
async function shown(kind: ViewKind, id: string): Promise<boolean> {
  switch (kind) {
    case "investor": return firms.has(id);
    case "support": return (await supportCatalog()).programs.some(p => String(p.id) === id);
    case "talk": return (await talkStore()?.posts({ ids: [id] }))?.length === 1;
    case "mentor": {
      const [, settings] = await Promise.all([mentorsReady(), siteSettings()]);
      return !!findMentor(id) && !mentorHidden(id, settings);
    }
    case "event": {
      if (/^record-[0-3]$/.test(id)) return true;
      const settings = await siteSettings();
      return !!findEventIn(id, settings) && !eventHidden(id, settings);
    }
  }
}

export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site"), origin = request.headers.get("origin");
  if (site && site !== "same-origin") return reply({ error: "origin" }, 403);
  if (origin) {
    try { if (new URL(origin).host !== request.headers.get("host")) return reply({ error: "origin" }, 403); } catch { return reply({ error: "origin" }, 403); }
  }
  if (isBot(request.headers.get("user-agent"))) return reply({});
  let raw: unknown;
  try { raw = JSON.parse((await request.text()).slice(0, 300))?.i; } catch { return reply({ error: "input" }, 400); }
  const item = viewItem(raw), store = getStore();
  if (!item) return reply({ error: "input" }, 400);
  // 방문 기록이 두는 익명 번호. 쿠키를 막은 브라우저는 같은 사람인지 알 수 없어 세지 않는다
  const visitor = validVisitor((await cookies()).get(VISITOR_COOKIE)?.value);
  if (!store || !visitor || over("v:" + visitor, MAX_PER_VISITOR) || over("ip:" + clientIp(request.headers), MAX_PER_IP)) return reply({});
  try {
    if (!(await shown(item.kind, item.id))) return reply({ error: "missing" }, 404);
    const key = item.kind + ":" + item.id, day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
    return reply({ views: await store.recordView(key, createHash("sha256").update([day, key, visitor].join("|")).digest("base64url")) });
  } catch (e) {
    if (!unready(e)) console.error("[content view]", e);
    return reply({ error: "save" }, 503);
  }
}
