import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { after } from "next/server";
import { visitorWho } from "@/lib/mentoring/auth";
import { companySession } from "@/lib/mentoring/company-access";
import { getStore, missingTable } from "@/lib/mentoring/store";
import { cleanPath, deviceOf, isBot, refHost, VISIT_LIMITS } from "@/lib/site/visits";

/**
 * 페이지 방문 기록 (사이트 관리 > 트래픽). 화면마다 SiteBeacon이 주소만 보낸다.
 * /mentoring 아래에 두어 멘토·관리자·기업 로그인 쿠키(path=/mentoring)를 읽는다.
 * IP는 남기지 않고, 브라우저마다 익명 번호(op_vid, 1년)를 둔다. 실패해도 화면에는 아무 영향이 없다.
 */
export const dynamic = "force-dynamic";

const VID = "op_vid";
const done = () => new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });

/**
 * 너무 자주 보내면 버린다 (서버 한 대 기준 1분). 사람이 페이지를 넘기는 속도로는 걸리지 않는다.
 * - 브라우저 번호(op_vid)마다 30번
 * - 같은 주소(IP)는 600번: 행사장 와이파이처럼 여러 사람이 한 주소를 같이 써도 걸리지 않을 만큼 넉넉하게
 * 주소(IP)는 이 메모리에서만 잠깐 쓰고 어디에도 남기지 않는다.
 */
const WINDOW_MS = 60_000;
const MAX_PER_VISITOR = 30;
const MAX_PER_IP = 600;
const recent = new Map<string, { at: number; count: number }>();
function over(key: string, max: number, now: number) {
  const hit = recent.get(key);
  if (!hit || now - hit.at > WINDOW_MS) {
    recent.set(key, { at: now, count: 1 });
    return false;
  }
  hit.count++;
  return hit.count > max;
}
function tooMany(request: Request, visitor: string | null) {
  const ip = (request.headers.get("x-forwarded-for") ?? request.headers.get("x-real-ip") ?? "").split(",")[0].trim() || "unknown";
  const now = Date.now();
  if (recent.size > 20_000) for (const [k, v] of recent) if (now - v.at > WINDOW_MS) recent.delete(k);
  const byIp = over(`ip:${ip}`, MAX_PER_IP, now);
  const byVisitor = visitor ? over(`v:${visitor}`, MAX_PER_VISITOR, now) : false;
  return byIp || byVisitor;
}
const validVisitor = (v: string | undefined) => (v && /^[A-Za-z0-9_-]{16,40}$/.test(v) ? v : null);

export async function POST(request: Request) {
  const ua = request.headers.get("user-agent");
  if (isBot(ua)) return done();
  // 브라우저가 붙이는 표시: 다른 사이트에서 보낸 요청이면 받지 않는다
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return done();
  // 다른 사이트에서 보낸 기록은 받지 않는다
  const host = request.headers.get("host");
  const origin = request.headers.get("origin");
  if (origin) {
    try {
      if (new URL(origin).host !== host) return done();
    } catch {
      return done();
    }
  }
  let body: { p?: unknown; r?: unknown } | null = null;
  try {
    body = JSON.parse((await request.text()).slice(0, 2000));
  } catch {
    return done();
  }
  const path = cleanPath(body?.p);
  const store = getStore();
  if (!path || !store) return done();

  const jar = await cookies();
  const known = validVisitor(jar.get(VID)?.value);
  // 다른 사이트 요청을 거른 뒤에 센다 (걸러진 요청이 진짜 방문자 몫을 쓰지 않게)
  if (tooMany(request, known)) return done();
  let visitor = known;
  if (!visitor) {
    visitor = randomBytes(12).toString("base64url");
    jar.set(VID, visitor, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 365 * 24 * 60 * 60 });
  }
  // 로그인 쿠키만 읽는다 (저장소에 묻지 않는다)
  const company = await companySession().catch(() => null);
  const who = (await visitorWho().catch(() => null)) ?? (company ? `company:${company}` : null);
  const row = {
    visitor,
    who: who ? who.slice(0, VISIT_LIMITS.who) : null,
    path,
    referrer: refHost(body?.r, host),
    device: deviceOf(ua).slice(0, VISIT_LIMITS.device),
    country: (request.headers.get("x-vercel-ip-country") ?? "").slice(0, VISIT_LIMITS.country),
  };
  // 저장은 응답을 보낸 뒤에 한다: 브라우저 번호 쿠키가 바로 도착해야
  // 첫 화면에서 곧바로 다음 화면으로 넘어가도 같은 사람으로 센다
  after(async () => {
    try {
      await store.recordVisit(row);
    } catch (e) {
      // 표를 만들기 전(site_admin.sql 실행 전)에는 조용히 넘어간다
      if (!missingTable(e)) console.error("[site visit]", e);
    }
  });
  return done();
}
