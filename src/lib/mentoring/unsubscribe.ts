import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * 고객 메일 수신거부 링크: 멘토와 이메일을 서버 비밀값으로 서명한다.
 * 링크를 아는 사람만 그 이메일의 수신거부를 할 수 있다.
 */
const local = globalThis as typeof globalThis & { onairUnsubscribeKey?: Buffer };

function sign(mentor: string, email: string) {
  const secret = process.env.MENTOR_LOGIN_SECRET || process.env.ADMIN_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  return createHmac("sha256", secret || (local.onairUnsubscribeKey ??= randomBytes(32)))
    .update(JSON.stringify(["unsubscribe", mentor, email.toLowerCase()]))
    .digest("base64url");
}

export const unsubscribeToken = (mentor: string, email: string) =>
  `${Buffer.from(JSON.stringify([mentor, email.toLowerCase()])).toString("base64url")}.${sign(mentor, email)}`;

export function readUnsubscribeToken(token: string): { mentor: string; email: string } | null {
  const [data, sig] = token.split(".");
  if (!data || !sig || sig.length !== 43) return null;
  try {
    const [mentor, email] = JSON.parse(Buffer.from(data, "base64url").toString("utf8")) as [string, string];
    if (typeof mentor !== "string" || typeof email !== "string") return null;
    return timingSafeEqual(Buffer.from(sig), Buffer.from(sign(mentor, email))) ? { mentor, email } : null;
  } catch {
    return null;
  }
}
