import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { teamKey, type Project, type ProjectManager } from "./config";
import { reportPath } from "./report";
import { getStore } from "./store";
import type { MentorEvent } from "@/content/events";
import { allEvents } from "@/lib/site/custom-events";
import { programReportersOf, type ProgramReporter } from "@/lib/site/overrides";
import { orgAccountKey, type OrgAccount } from "@/lib/site/org-programs";
import { siteSettings } from "@/lib/site/settings";

/**
 * 기관 워크스페이스 로그인: 멘토링 담당자(기관·운영사)로 등록된 이메일만 들어온다.
 * 기업 화면과 같은 방식이다. 메일 링크(24시간)를 열면 서명한 쿠키(30일)로 로그인해 둔다.
 */

const DAY = 24 * 60 * 60;
const COOKIE = "om_org";
const SESSION_DAYS = 30;
const local = globalThis as typeof globalThis & { onairOrgKey?: Buffer };

function sign(kind: "link" | "session", email: string, expiry: string) {
  const key = process.env.MENTOR_LOGIN_SECRET || process.env.ADMIN_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  return createHmac("sha256", key || (local.onairOrgKey ??= randomBytes(32))).update(JSON.stringify(["org", kind, email, expiry])).digest("base64url");
}
const sameSig = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const now = () => Math.floor(Date.now() / 1000);

function pack(kind: "link" | "session", email: string, seconds: number) {
  const e = teamKey(email);
  const expiry = String(now() + seconds);
  return `${expiry}.${Buffer.from(e).toString("base64url")}.${sign(kind, e, expiry)}`;
}
function unpack(kind: "link" | "session", token: string | undefined) {
  const m = /^(\d{10})\.([A-Za-z0-9_-]{4,200})\.([A-Za-z0-9_-]{43})$/.exec(token ?? "");
  if (!m || Number(m[1]) <= now()) return null;
  const email = Buffer.from(m[2], "base64url").toString("utf8");
  if (!email.includes("@") || email.length > 120) return null;
  return sameSig(sign(kind, email, m[1]), m[3]) ? email : null;
}

export const orgLinkPath = (email: string) => `/mentoring/org/login/${pack("link", email, DAY)}`;
export const orgLinkEmail = (token: string) => unpack("link", token);

export async function setOrgSession(email: string) {
  (await cookies()).set(COOKIE, pack("session", email, SESSION_DAYS * DAY), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/mentoring",
    maxAge: SESSION_DAYS * DAY,
  });
}
export async function clearOrgSession() {
  (await cookies()).set(COOKIE, "", { path: "/mentoring", maxAge: 0 });
}
export async function orgSession() {
  return unpack("session", (await cookies()).get(COOKIE)?.value);
}

export type OrgProject = { project: Project; manager: ProjectManager; report: string };

export type OrgProgram = { event: MentorEvent; reporter: ProgramReporter };

/** 운영자가 승인한 기관 계정 (없으면 null) */
export async function orgAccount(rawEmail: string): Promise<OrgAccount | null> {
  return (await siteSettings()).companies.get(orgAccountKey(teamKey(rawEmail)))?.org_account ?? null;
}

/** 이 이메일이 보고 담당자로 초대된 프로그램들 */
export async function orgPrograms(rawEmail: string): Promise<OrgProgram[]> {
  const email = teamKey(rawEmail);
  const settings = await siteSettings();
  const out: OrgProgram[] = [];
  for (const event of allEvents(settings)) {
    const reporter = programReportersOf(event.slug, settings).find((r) => teamKey(r.email) === email);
    if (reporter) out.push({ event, reporter });
  }
  return out;
}

/** 이 이메일이 담당자로 등록된 멘토링들과 담당자별 보고서 주소 */
export async function orgProjects(rawEmail: string): Promise<OrgProject[]> {
  const email = teamKey(rawEmail);
  const store = getStore();
  if (!store) return [];
  const out: OrgProject[] = [];
  for (const project of await store.listProjects()) {
    const manager = (project.managers ?? []).find((m) => m.key && teamKey(m.email) === email);
    if (manager) out.push({ project, manager, report: reportPath(project, manager) });
  }
  return out;
}
