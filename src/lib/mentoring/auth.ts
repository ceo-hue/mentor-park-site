import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { findMentor, type Mentor } from "@/content/mentors";
import { mentorPasswordMatches, storedMentorPasswords } from "./mentor-passwords";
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

/** Vercel 설정의 멘토 비밀번호 이름 (예: park-yonggeun → MENTOR_LOGIN_PASSWORD_PARK_YONGGEUN) */
export const mentorPasswordEnvName = (slug: string) => `MENTOR_LOGIN_PASSWORD_${slug.replace(/-/g, "_").toUpperCase()}`;
function envMentorPassword(slug: string) {
  return process.env[mentorPasswordEnvName(slug)];
}

/** 이 멘토의 로그인 비밀번호가 어디에 있는지: 사이트 관리에서 정한 것이 먼저, 없으면 Vercel 설정 */
type MentorCredential = { source: "site"; hash: string; updatedAt: string } | { source: "env"; password: string };
async function mentorCredential(slug: string): Promise<MentorCredential | null> {
  const stored = (await storedMentorPasswords()).get(slug);
  if (stored) return { source: "site", hash: stored.hash, updatedAt: stored.updated_at };
  const env = envMentorPassword(slug);
  return env ? { source: "env", password: env } : null;
}

export type MentorPasswordSource = { source: "site" | "env" | null; updatedAt: string | null; ready: boolean };
/** 사이트 관리 화면용: 비밀번호가 어디에 있는지 (값은 돌려주지 않는다) */
export async function mentorPasswordSources(slugs: readonly string[]) {
  const enabled = Boolean(mentorSessionKey());
  const out = new Map<string, MentorPasswordSource>();
  for (const slug of slugs) {
    const c = await mentorCredential(slug);
    out.set(slug, { source: c?.source ?? null, updatedAt: c?.source === "site" ? c.updatedAt : null, ready: enabled && Boolean(c) });
  }
  return out;
}

function mentorSessionKey() {
  // 개발 중에만: 설정이 없어도 멘토 로그인을 시험할 수 있게 (운영에서는 설정이 없으면 멘토 로그인을 막는다)
  return process.env.MENTOR_LOGIN_SECRET || process.env.ADMIN_SECRET || (process.env.NODE_ENV !== "production" ? "dev-mentor-session" : undefined);
}

/** 로그인 쿠키를 서명할 열쇠가 있는지 (없으면 멘토 로그인 자체를 쓸 수 없다) */
export const mentorLoginConfigured = () => Boolean(mentorSessionKey());

export async function mentorLoginEnabled(slug: string) {
  return Boolean(mentorSessionKey() && (await mentorCredential(slug)));
}

export async function checkMentorPassword(slug: string, input: string) {
  const c = await mentorCredential(slug);
  if (!c) return false;
  return c.source === "site" ? mentorPasswordMatches(input, c.hash) : passwordMatches(input, c.password);
}

/** 로그인 쿠키 서명: 비밀번호가 바뀌면(사이트 관리 · Vercel 어느 쪽이든) 예전 쿠키는 더 쓰지 못한다 */
async function signMentorSession(slug: string, expires: string) {
  const key = mentorSessionKey();
  const c = await mentorCredential(slug);
  if (!key || !c) return null;
  const marker = c.source === "site" ? `site:${c.hash}` : c.password;
  return createHmac("sha256", key)
    .update(JSON.stringify(["mentor-password-login", slug, marker, expires]))
    .digest("base64url");
}

export async function setMentorSession(mentor: Mentor) {
  const expires = String(Math.floor(Date.now() / 1000) + MENTOR_SESSION_SECONDS);
  const signature = await signMentorSession(mentor.slug, expires);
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
  const match = cookie?.match(/^([a-z0-9-]+)\.(\d{10,})\.(?:(mail)\.)?([A-Za-z0-9_-]{43})$/);
  if (!match) return null;
  const [, slug, expires, viaMail, signature] = match;
  if (!findMentor(slug) || Number(expires) <= Math.floor(Date.now() / 1000)) return null;
  if (viaMail) {
    // 메일로 들어온 로그인: 등록 이메일이 바뀌면 예전 로그인은 더 쓰지 못한다 (채널 이메일을 읽어야 해서 프로필을 먼저 읽는다)
    await mentorsReady();
    const mentor = findMentor(slug);
    const email = mentor ? mentorLoginEmail(mentor) : null;
    const expected = email ? signMentorMail("session", slug, email, expires) : null;
    return mentor && expected && sameSignature(signature, expected) ? mentor : null;
  }
  const mentor = findMentor(slug);
  const expected = await signMentorSession(slug, expires);
  return mentor && expected && sameSignature(signature, expected) ? mentor : null;
}

const sameSignature = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/**
 * 메일 로그인에 쓰는 주소: 멘토가 '내 채널'에 적은 개인 이메일.
 * 운영자 멘토(사이트 관리자)는 기본 주소(운영자 메일함)도 쓴다. 그 밖에 개인 이메일이 없는 멘토는 메일 로그인을 쓸 수 없다
 * (기본 주소가 운영자 메일함이라, 운영자가 그 멘토로 들어가게 되지 않게)
 */
export function mentorLoginEmail(mentor: Mentor): string | null {
  const own = mentor.channel?.email?.trim().toLowerCase();
  if (own) return own;
  return siteAdminMentors().includes(mentor.slug) && mentor.email ? mentor.email.trim().toLowerCase() : null;
}

function signMentorMail(kind: "link" | "session", slug: string, email: string, expires: string) {
  const key = mentorSessionKey();
  if (!key) return null;
  return createHmac("sha256", key).update(JSON.stringify(["mentor-mail-login", kind, slug, email, expires])).digest("base64url");
}

/** 메일로 보낼 로그인 주소 (사이트 주소 없이). 이메일이 없거나 로그인을 쓸 수 없으면 null */
export function mentorMailLinkPath(mentor: Mentor, seconds: number, next?: string) {
  const email = mentorLoginEmail(mentor);
  const expires = String(Math.floor(Date.now() / 1000) + seconds);
  const signature = email ? signMentorMail("link", mentor.slug, email, expires) : null;
  if (!signature) return null;
  const path = `/mentoring/login/mail/${mentor.slug}.${expires}.${signature}`;
  return next ? `${path}?next=${encodeURIComponent(next)}` : path;
}

/** 메일 로그인 링크가 맞으면 그 멘토 (만료 · 이메일 변경 · 위조면 null) */
export async function mentorFromMailLink(token: string) {
  const match = /^([a-z0-9-]+)\.(\d{10,})\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!match) return null;
  const [, slug, expires, signature] = match;
  if (Number(expires) <= Math.floor(Date.now() / 1000)) return null;
  await mentorsReady();
  const mentor = findMentor(slug);
  const email = mentor ? mentorLoginEmail(mentor) : null;
  const expected = email ? signMentorMail("link", slug, email, expires) : null;
  return mentor && expected && sameSignature(signature, expected) ? mentor : null;
}

/** 메일 링크로 들어온 멘토를 7일 동안 로그인해 둔다 */
export async function setMentorMailSession(mentor: Mentor) {
  const email = mentorLoginEmail(mentor);
  const expires = String(Math.floor(Date.now() / 1000) + MENTOR_SESSION_SECONDS);
  const signature = email ? signMentorMail("session", mentor.slug, email, expires) : null;
  if (!signature) throw new Error("Mentor mail sign-in is missing its configuration");
  (await cookies()).set(MENTOR_COOKIE, `${mentor.slug}.${expires}.mail.${signature}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/mentoring",
    maxAge: MENTOR_SESSION_SECONDS,
  });
}

const BUILT_IN_SITE_ADMINS = ["park-yonggeun", "lee-kyungsun"];

/**
 * 사이트 관리자 멘토: 자기 비밀번호로 로그인해도 관리자(모든 멘토 관리 + 사이트 관리)로 들어간다.
 * 기본은 박용근 · 이경선 멘토. 환경 변수 SITE_ADMIN_MENTORS에 slug를 쉼표로 적으면 그 멘토도 더한다.
 */
export function siteAdminMentors() {
  const extra = (process.env.SITE_ADMIN_MENTORS ?? "").split(",").map((x) => x.trim()).filter(Boolean);
  return [...new Set([...BUILT_IN_SITE_ADMINS, ...extra])];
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
