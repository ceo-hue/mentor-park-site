import { mentors } from "@/content/mentors";
import { managementAccess, mentorLoginEmail } from "./auth";
import { companySession, knownCompany } from "./company-access";
import { teamKey } from "./config";
import { orgProjects, orgSession } from "./org-access";
import { getStore, ifMissing, mentorsReady } from "./store";

/**
 * 회원: 하나의 로그인 문에서 이메일로 누구인지 가른다.
 * - 기업(예비창업 포함): 가입했거나 멘토링에 참여한 이메일 → 기업 워크스페이스
 * - 멘토: 멘토 프로필의 로그인 이메일 → 멘토 워크스페이스(멘토링 관리)
 * - 기관: 프로젝트 담당자로 등록된 이메일 → 기관 워크스페이스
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
  const orgs = await orgProjects(email);
  const store = getStore();
  const saved = store ? await store.getCompany(email).catch(ifMissing(null)) : null;
  const known = saved ?? (store ? await knownCompany(store, email) : null);
  return { mentor: mentor ?? null, org: orgs.length > 0, company: Boolean(known), companyName: known?.person || "" };
}

/** 지금 로그인한 회원 (한 브라우저에서 여러 역할이면 관리자 > 멘토 > 기관 > 기업) */
export async function currentMember(): Promise<{ role: MemberRole; name: string; home: string } | null> {
  const access = await managementAccess();
  if (access?.role === "admin") return { role: "admin", name: access.self?.name ?? "관리자", home: MEMBER_HOME.admin };
  if (access?.role === "mentor") return { role: "mentor", name: access.mentor.name, home: `${MEMBER_HOME.mentor}?mentor=${encodeURIComponent(access.mentor.slug)}` };
  const org = await orgSession();
  if (org) {
    const list = await orgProjects(org);
    if (list.length) return { role: "org", name: list[0].manager.name, home: MEMBER_HOME.org };
  }
  const company = await companySession();
  if (company) {
    const store = getStore();
    const saved = store ? await store.getCompany(company).catch(ifMissing(null)) : null;
    return { role: "company", name: saved?.company || saved?.person || "", home: MEMBER_HOME.company };
  }
  return null;
}
