import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

/**
 * 멘토 관리 화면 로그인: 비밀번호 하나(ADMIN_PASSWORD)로 들어가고, 서명한 쿠키로 유지한다.
 * 개발 중에 ADMIN_PASSWORD가 없으면 "dev-admin"을 쓴다. 운영에서 없으면 관리 화면을 막는다.
 */
const COOKIE = "om_mentor";

function password() {
  return process.env.ADMIN_PASSWORD || (process.env.NODE_ENV !== "production" ? "dev-admin" : "");
}
function secret() {
  return process.env.ADMIN_SECRET || password();
}
const sign = (v: string) => createHmac("sha256", secret()).update(v).digest("base64url");

export function adminEnabled() {
  return Boolean(password());
}

export function checkPassword(input: string) {
  const pw = password();
  if (!pw) return false;
  const a = Buffer.from(input);
  const b = Buffer.from(pw);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function setAdminCookie() {
  const issued = String(Date.now());
  (await cookies()).set(COOKIE, `${issued}.${sign(issued)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/mentoring",
    maxAge: 60 * 60 * 24 * 14,
  });
}

export async function clearAdminCookie() {
  (await cookies()).delete({ name: COOKIE, path: "/mentoring" });
}

export async function isAdmin() {
  if (!adminEnabled()) return false;
  const v = (await cookies()).get(COOKIE)?.value;
  if (!v) return false;
  const [issued, sig] = v.split(".");
  if (!issued || !sig) return false;
  const expected = sign(issued);
  return sig.length === expected.length && timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
}
