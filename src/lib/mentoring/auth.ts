import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { findMentor, type Mentor } from "@/content/mentors";
import { mentorsReady } from "./store";

/**
 * 멘토 관리 화면 로그인: 비밀번호 하나(ADMIN_PASSWORD)로 들어가고, 서명한 쿠키로 유지한다.
 * 개발 중에 ADMIN_PASSWORD가 없으면 "dev-admin"을 쓴다. 운영에서 없으면 관리 화면을 막는다.
 */
const COOKIE = "om_mentor";
const ADMIN_SESSION_SECONDS = 14 * 24 * 60 * 60;
const MENTOR_COOKIE = "om_mentor_session";
const MENTOR_SESSION_SECONDS = 7 * 24 * 60 * 60;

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

function passwordMatches(input: string, expected: string | undefined) {
  if (!expected) return false;
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(input), digest(expected));
}

export function checkPassword(input: string) {
  return passwordMatches(input, password());
}

export async function setAdminCookie() {
  const issued = String(Date.now());
  (await cookies()).set(COOKIE, `${issued}.${sign(issued)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/mentoring",
    maxAge: ADMIN_SESSION_SECONDS,
  });
}

export async function clearAdminCookie() {
  (await cookies()).delete({ name: COOKIE, path: "/mentoring" });
}

export async function isAdmin() {
  if (!adminEnabled()) return false;
  const value = (await cookies()).get(COOKIE)?.value;
  const match = value?.match(/^(\d{13})\.([A-Za-z0-9_-]{43})$/);
  if (!match) return false;
  const [, issued, signature] = match;
  const age = Date.now() - Number(issued);
  if (age < 0 || age >= ADMIN_SESSION_SECONDS * 1000) return false;
  return timingSafeEqual(Buffer.from(signature), Buffer.from(sign(issued)));
}

function mentorPassword(slug: string) {
  const suffix = slug.replace(/-/g, "_").toUpperCase();
  return process.env[`MENTOR_LOGIN_PASSWORD_${suffix}`];
}

function mentorSessionKey() {
  return process.env.MENTOR_LOGIN_SECRET || process.env.ADMIN_SECRET;
}

export function mentorLoginEnabled(slug: string) {
  return Boolean(mentorSessionKey() && mentorPassword(slug));
}

export function checkMentorPassword(slug: string, input: string) {
  return passwordMatches(input, mentorPassword(slug));
}

function signMentorSession(slug: string, expires: string) {
  const key = mentorSessionKey();
  const configuredPassword = mentorPassword(slug);
  if (!key || !configuredPassword) return null;
  return createHmac("sha256", key)
    .update(JSON.stringify(["mentor-password-login", slug, configuredPassword, expires]))
    .digest("base64url");
}

export async function setMentorSession(mentor: Mentor) {
  const expires = String(Math.floor(Date.now() / 1000) + MENTOR_SESSION_SECONDS);
  const signature = signMentorSession(mentor.slug, expires);
  if (!signature) throw new Error("Mentor password sign-in is missing its configuration");
  (await cookies()).set(MENTOR_COOKIE, `${mentor.slug}.${expires}.${signature}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/mentoring",
    maxAge: MENTOR_SESSION_SECONDS,
  });
}

export async function clearMentorSession() {
  (await cookies()).delete({ name: MENTOR_COOKIE, path: "/mentoring" });
}

async function signedInMentor() {
  if (!mentorSessionKey()) return null;
  const cookie = (await cookies()).get(MENTOR_COOKIE)?.value;
  const match = cookie?.match(/^([a-z0-9-]+)\.(\d{10,})\.([A-Za-z0-9_-]{43})$/);
  if (!match) return null;
  const [, slug, expires, signature] = match;
  const mentor = findMentor(slug);
  if (!mentor || Number(expires) <= Math.floor(Date.now() / 1000)) return null;
  const expected = signMentorSession(slug, expires);
  return expected && timingSafeEqual(Buffer.from(signature), Buffer.from(expected)) ? mentor : null;
}

/**
 * 사이트 관리자 멘토: 자기 비밀번호로 로그인해도 관리자(모든 멘토 관리 + 사이트 관리)로 들어간다.
 * 바꾸려면 환경 변수 SITE_ADMIN_MENTORS에 slug를 쉼표로 적는다 (없으면 박용근 멘토).
 */
export function siteAdminMentors() {
  return (process.env.SITE_ADMIN_MENTORS ?? "park-yonggeun").split(",").map((x) => x.trim()).filter(Boolean);
}

/** admin: 관리자 비밀번호로 들어왔거나(self 없음) 사이트 관리자 멘토(self = 그 멘토) */
type ManagementAccess = { role: "admin"; self?: Mentor } | { role: "mentor"; mentor: Mentor };

export async function managementAccess(): Promise<ManagementAccess | null> {
  // 관리 화면과 그 화면의 동작(메일 보내기 등)은 모두 여기를 거친다: 고친 프로필을 먼저 읽어 둔다
  await mentorsReady();
  const mentor = await signedInMentor();
  if (mentor) return siteAdminMentors().includes(mentor.slug) ? { role: "admin", self: mentor } : { role: "mentor", mentor };
  return (await isAdmin()) ? { role: "admin" } : null;
}

/** 사이트 관리 화면(/mentoring/site)에 들어갈 수 있는지: 관리자 비밀번호 또는 사이트 관리자 멘토 */
export async function siteAdminAccess() {
  const access = await managementAccess();
  return access?.role === "admin" ? access : null;
}

/** 방문 기록용: 지금 로그인한 사람 (프로필을 읽지 않는 가벼운 확인). 모르면 null */
export async function visitorWho(): Promise<string | null> {
  const mentor = await signedInMentor();
  if (mentor) return `mentor:${mentor.slug}`;
  return (await isAdmin()) ? "admin" : null;
}

export async function canManageMentor(slug: string) {
  const access = await managementAccess();
  return access?.role === "admin" || (access?.role === "mentor" && access.mentor.slug === slug);
}
