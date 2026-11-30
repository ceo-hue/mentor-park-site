import { createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";

const SESSION_SECONDS = 60 * 60 * 24;
const deriveKey = promisify(scrypt);
const cookieName = (mentor: string) => `om_schedule_${mentor}`;

export function schedulePath(mentor: string) {
  return `/mentoring/schedule?${new URLSearchParams({ mentor })}`;
}

/** 멘토 창의 시트 주소 (프로필 | 멘토링 일정) */
export function mentorSheetPath(mentor: string, sheet: "profile" | "schedule" = "profile") {
  return sheet === "schedule" ? `/mentoring/mentors/${mentor}?sheet=schedule` : `/mentoring/mentors/${mentor}`;
}

export async function hashSchedulePassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const key = (await deriveKey(password, salt, 32)) as Buffer;
  return `${salt}.${key.toString("hex")}`;
}

export async function checkSchedulePassword(password: string, passwordHash: string) {
  const stored = passwordHash.match(/^([a-f0-9]{32})\.([a-f0-9]{64})$/);
  if (!stored) return false;
  const [, salt, key] = stored;
  const candidate = (await deriveKey(password, salt, 32)) as Buffer;
  return timingSafeEqual(candidate, Buffer.from(key, "hex"));
}

function sign(mentor: string, expires: string, passwordHash: string) {
  return createHmac("sha256", passwordHash).update(`${cookieName(mentor)}:${expires}`).digest("base64url");
}

export async function setScheduleAccessCookie(mentor: string, passwordHash: string) {
  const expires = String(Math.floor(Date.now() / 1000) + SESSION_SECONDS);
  (await cookies()).set(cookieName(mentor), `${expires}.${sign(mentor, expires, passwordHash)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/mentoring",
    maxAge: SESSION_SECONDS,
  });
}

export async function hasScheduleAccess(mentor: string, passwordHash: string) {
  const value = (await cookies()).get(cookieName(mentor))?.value;
  const match = value?.match(/^(\d{10,})\.([A-Za-z0-9_-]{43})$/);
  if (!match) return false;

  const [, expires, signature] = match;
  if (Number(expires) <= Math.floor(Date.now() / 1000)) return false;
  return timingSafeEqual(Buffer.from(signature), Buffer.from(sign(mentor, expires, passwordHash)));
}
