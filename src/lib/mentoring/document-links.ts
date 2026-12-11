import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * 서류 메일의 '다운로드' 버튼 링크: 멘토·서류·고객(기록용 id)·사용 기한을 서버 비밀값으로 서명한다.
 * 링크를 아는 사람만, 기한(보낸 날 + 30일)까지 그 서류 하나를 내려받을 수 있다.
 */
export const DOCUMENT_LINK_DAYS = 30;
/** 멘티 안내 메일의 자료 링크는 프로젝트 기간을 넉넉히 덮도록 90일 */
export const INVITE_DOCUMENT_LINK_DAYS = 90;

const local = globalThis as typeof globalThis & { onairDocumentLinkKey?: Buffer };
type Payload = { mentor: string; id: string; contact: string; until: string };

function sign(p: Payload) {
  const secret = process.env.MENTOR_LOGIN_SECRET || process.env.ADMIN_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  return createHmac("sha256", secret || (local.onairDocumentLinkKey ??= randomBytes(32)))
    .update(JSON.stringify(["document-link", p.mentor, p.id, p.contact, p.until]))
    .digest("base64url");
}

/** 기한: 보내는 날(예약이면 예약한 날, 한국 날짜) + 30일 → YYYY-MM-DD */
export function documentLinkUntil(from: Date = new Date(), days = DOCUMENT_LINK_DAYS) {
  return new Date(from.getTime() + 9 * 3_600_000 + days * 86_400_000).toISOString().slice(0, 10);
}

/** contact는 고객 기록 id (테스트·미리보기는 빈 값 → 내려받아도 기록하지 않는다) */
export function documentLinkToken(p: Payload) {
  return `${Buffer.from(JSON.stringify([p.mentor, p.id, p.contact, p.until])).toString("base64url")}.${sign(p)}`;
}

export function readDocumentLinkToken(token: string): Payload | null {
  const [data, sig] = token.split(".");
  if (!data || !sig || sig.length !== 43 || data.length > 400) return null;
  try {
    const [mentor, id, contact, until] = JSON.parse(Buffer.from(data, "base64url").toString("utf8")) as string[];
    if (![mentor, id, contact, until].every((x) => typeof x === "string") || !/^\d{4}-\d{2}-\d{2}$/.test(until)) return null;
    const p = { mentor, id, contact, until };
    return timingSafeEqual(Buffer.from(sig), Buffer.from(sign(p))) ? p : null;
  } catch {
    return null;
  }
}
