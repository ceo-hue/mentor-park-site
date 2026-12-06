import { createHmac, randomBytes } from "node:crypto";

/**
 * 문자 발송 (솔라피). 세 값이 모두 있으면 보낸다.
 * - SOLAPI_API_KEY, SOLAPI_API_SECRET: 솔라피 콘솔에서 만든 API 키
 * - SMS_FROM: 솔라피에 등록한 발신번호 (예: 01012345678)
 * 하나라도 없으면 개발 중에는 .data/sms-outbox 에 남기고, 운영에서는 보내지 않는다.
 * 문자는 메일을 돕는 것이라 실패해도 예외를 내지 않고 false 만 돌려준다.
 */
const realSms = () => Boolean(process.env.SOLAPI_API_KEY && process.env.SOLAPI_API_SECRET && process.env.SMS_FROM);
const devOutbox = () => process.env.NODE_ENV !== "production" && !realSms();
/** 문자를 보낼 수 있는지 (개발용 보관함 포함) */
export const smsEnabled = () => realSms() || devOutbox();
/** 실제 솔라피로 나가는지 */
export const smsLive = realSms;

/** 휴대폰 번호만 숫자로 남긴다 (010-1234-5678 → 01012345678). 휴대폰 번호가 아니면 null */
export function mobileNumber(raw: string | null | undefined) {
  const digits = String(raw ?? "").replace(/\D/g, "").replace(/^82(?=1)/, "0");
  return /^01[016789]\d{7,8}$/.test(digits) ? digits : null;
}

/** 등록한 발신번호를 가려서 보여 준다 (010-****-5678) */
export function maskedSender() {
  const n = mobileNumber(process.env.SMS_FROM) ?? String(process.env.SMS_FROM ?? "").replace(/\D/g, "");
  return n.length >= 8 ? `${n.slice(0, 3)}-****-${n.slice(-4)}` : "";
}

/** 문자 길이(바이트): 한글 등은 2, 영문·숫자·기호는 1. 90바이트까지는 단문(SMS), 넘으면 장문(LMS) */
export const SMS_BYTES = 90;
export function smsBytes(text: string) {
  let n = 0;
  for (const ch of text) n += ch.charCodeAt(0) <= 0x7f ? 1 : 2;
  return n;
}
export const smsType = (text: string) => (smsBytes(text) <= SMS_BYTES ? "SMS" : "LMS");

const SALT_CHARS = "1234567890abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** 솔라피 API 키 인증 머리말: HMAC-SHA256(날짜 + 솔트, 비밀 키), hex */
export function solapiAuth(apiKey: string, apiSecret: string, now = new Date(), salt = randomSalt()) {
  const date = now.toISOString().replace(/\.\d{3}Z$/, "Z");
  const signature = createHmac("sha256", apiSecret).update(date + salt).digest("hex");
  return `HMAC-SHA256 apiKey=${apiKey}, date=${date}, salt=${salt}, signature=${signature}`;
}
function randomSalt() {
  return Array.from(randomBytes(32), (b) => SALT_CHARS[b % SALT_CHARS.length]).join("");
}

/** 문자 한 통. 장문은 제목을 붙인다 */
export async function sendText(to: string, text: string, subject = "[온에어플래닛] 멘토링 안내"): Promise<boolean> {
  const phone = mobileNumber(to);
  if (!phone || !text.trim()) return false;
  const type = smsType(text);
  if (devOutbox()) {
    try {
      const { mkdir, writeFile } = await import("node:fs/promises");
      const path = await import("node:path");
      const dir = path.join(process.cwd(), ".data", "sms-outbox");
      await mkdir(dir, { recursive: true });
      const file = path.join(dir, `${new Date().toISOString().replace(/[:.]/g, "-")}-${phone.slice(-4)}.txt`);
      await writeFile(file, `받는 사람: ${phone}\n종류: ${type} (${smsBytes(text)}바이트)\n${type === "LMS" ? `제목: ${subject}\n` : ""}\n${text}\n`);
      return true;
    } catch (e) {
      console.error("[mentoring sms outbox]", e);
      return false;
    }
  }
  if (!realSms()) return false;
  const from = mobileNumber(process.env.SMS_FROM) ?? String(process.env.SMS_FROM).replace(/\D/g, "");
  try {
    const res = await fetch("https://api.solapi.com/messages/v4/send-many/fast", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: solapiAuth(process.env.SOLAPI_API_KEY!, process.env.SOLAPI_API_SECRET!) },
      body: JSON.stringify({ messages: [{ to: phone, from, text, type, ...(type === "LMS" ? { subject } : {}) }] }),
      signal: AbortSignal.timeout(8000),
    });
    const body = (await res.json().catch(() => null)) as { failedMessageList?: { statusMessage?: string }[]; errorCode?: string; errorMessage?: string } | null;
    if (!res.ok) {
      console.error("[mentoring sms]", res.status, body?.errorCode, body?.errorMessage);
      return false;
    }
    if (body?.failedMessageList?.length) {
      console.error("[mentoring sms] 접수 실패", body.failedMessageList.map((f) => f.statusMessage).join(", "));
      return false;
    }
    return true;
  } catch (e) {
    console.error("[mentoring sms]", e);
    return false;
  }
}
