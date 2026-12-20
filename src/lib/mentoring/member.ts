import { mentors } from "@/content/mentors";
import { managementAccess, mentorLoginEmail } from "./auth";
import { companySession, knownCompany } from "./company-access";
import { teamKey } from "./config";
import { orgAccount, orgPrograms, orgProjects, orgSession } from "./org-access";
import { getStore, ifMissing, mentorsReady } from "./store";

/**
 * 회원: 하나의 로그인 문에서 이메일로 누구인지 가른다.
 * - 기업(예비창업 포함): 가입했거나 멘토링에 참여한 이메일 → 기업 워크스페이스
 * - 멘토: 멘토 프로필의 로그인 이메일 → 멘토 워크스페이스(멘토링 관리)
 * - 기관: 멘토링 담당자로 등록된 이메일 → 기관 워크스페이스
 * 관리자(원장님)는 멘토 로그인 + 관리자 권한이다.
 */

export type MemberRole = "company" | "mentor" | "org" | "admin";

/** 역할마다 로그인하면 가는 곳 */
export const MEMBER_HOME: Record<MemberRole, string> = {
  company: "/mentoring/company",
  mentor: "/mentoring/admin",
  org: "/mentoring/org",
  admin: "/mentoring/admin",
};
export const MEMBER_LABEL: Record<MemberRole, string> = {
  company: "기업 워크스페이스",
  mentor: "멘토 워크스페이스",
  org: "기관 워크스페이스",
  admin: "관리자 워크스페이스",
};

/** 이 이메일로 들어갈 수 있는 역할들 (멘토 > 기관 > 기업 순) */
export async function rolesForEmail(rawEmail: string) {
  const email = teamKey(rawEmail);
  await mentorsReady();
  const mentor = mentors.find((m) => {
    const e = mentorLoginEmail(m);
    return e && teamKey(e) === email;
  });
  const [orgs, programs, account] = await Promise.all([orgProjects(email), orgPrograms(email), orgAccount(email)]);
  const store = getStore();
  const saved = store ? await store.getCompany(email).catch(ifMissing(null)) : null;
  const known = saved ?? (store ? await knownCompany(store, email) : null);
  return { mentor: mentor ?? null, org: orgs.length > 0 || programs.length > 0 || Boolean(account), company: Boolean(known), companyName: known?.person || "" };
}

/** 지금 로그인한 회원 (한 브라우저에서 여러 역할이면 관리자 > 멘토 > 기관 > 기업) */
type Member = { role: MemberRole; name: string; home: string };
type Session = { member: Member; identity: string; email: string | null };

/** Server only. The account identity never comes from a browser-supplied form field. */
export async function memberSession(): Promise<Session | null> {
  const access = await managementAccess();
  if (access) {
    const person = access.role === "admin" ? access.self : access.mentor;
    const member = access.role === "admin"
      ? { role: access.role, name: person?.name ?? "관리자", home: MEMBER_HOME.admin }
      : { role: access.role, name: access.mentor.name, home: `${MEMBER_HOME.mentor}?mentor=${encodeURIComponent(access.mentor.slug)}` };
    return { member, identity: person ? "mentor:" + person.slug : "admin", email: person ? mentorLoginEmail(person) : null };
  }
  const org = await orgSession();
  if (org) {
    const [programs, list, account] = await Promise.all([orgPrograms(org), orgProjects(org), orgAccount(org)]);
    const name = account?.name ?? programs[0]?.reporter.name ?? list[0]?.manager.name;
    if (name !== undefined) return { member: { role: "org", name, home: MEMBER_HOME.org }, identity: "org:"+teamKey(org), email: teamKey(org) };
  }
  const company = await companySession();
  if (company) {
    const store = getStore();
    const saved = store ? await store.getCompany(company).catch(ifMissing(null)) : null;
    return { member: { role: "company", name: saved?.company || saved?.person || "", home: MEMBER_HOME.company }, identity: "company:"+teamKey(company), email: teamKey(company) };
  }
  return null;
}

export async function currentMember(): Promise<Member | null> {
  return (await memberSession())?.member ?? null;
}
