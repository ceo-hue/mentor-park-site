/**
 * 너무 자주 오는 요청을 거른다 (서버 한 대의 메모리 기준, 창 하나 동안 몇 번까지).
 * 주소(IP)는 이 메모리에서만 잠깐 쓰고 어디에도 남기지 않는다.
 */
export function rateLimiter(windowMs: number) {
  const recent = new Map<string, { at: number; count: number }>();
  return function over(key: string, max: number, now = Date.now()) {
    if (recent.size > 20_000) for (const [k, v] of recent) if (now - v.at > windowMs) recent.delete(k);
    const hit = recent.get(key);
    if (!hit || now - hit.at > windowMs) {
      recent.set(key, { at: now, count: 1 });
      return false;
    }
    hit.count++;
    return hit.count > max;
  };
}

/** 요청한 곳의 주소(IP). Vercel이 앞에 붙여 준다 */
export const clientIp = (h: Headers) => (h.get("x-forwarded-for") ?? h.get("x-real-ip") ?? "").split(",")[0].trim() || "unknown";

/** 브라우저마다 두는 익명 번호 (방문 기록과 같은 쿠키) */
export const VISITOR_COOKIE = "op_vid";
export const validVisitor = (v: string | undefined) => (v && /^[A-Za-z0-9_-]{16,40}$/.test(v) ? v : null);
