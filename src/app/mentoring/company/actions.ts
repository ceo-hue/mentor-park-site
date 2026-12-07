"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { joinModeOf, SCHEDULE_PASSWORD_MAX_LENGTH, SCHEDULE_PASSWORD_MIN_LENGTH, teamKey, type Project } from "@/lib/mentoring/config";
import { sameContact } from "@/lib/mentoring/contacts";
import { accessKey, checkSchedulePassword, setScheduleAccessCookie } from "@/lib/mentoring/access";
import { JOIN_CLOSED, JOIN_FULL, joinRoster } from "@/lib/mentoring/roster-join";
import { revalidateMentoring } from "@/lib/mentoring/site";
import { COMPANY_LIMITS, type CompanyProfile } from "@/lib/mentoring/company";
import { clearCompanySession, companyLinkPath, companyOverview, companyProfile, companySession, knownCompany } from "@/lib/mentoring/company-access";
import { mailCompanyLink, mailEnabled } from "@/lib/mentoring/mail";
import { siteUrl } from "@/lib/mentoring/site";
import { getStore, ifMissing, missingTable } from "@/lib/mentoring/store";

export type CompanyState = { error?: string; ok?: boolean; message?: string };

const EMAIL = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;
const text = (form: FormData, name: string, max: number) => String(form.get(name) ?? "").trim().slice(0, max);

/** 이메일을 받아 로그인 링크를 보낸다. 참여한 기업인지는 밝히지 않는다 */
export async function requestCompanyLink(_prev: CompanyState, form: FormData): Promise<CompanyState> {
  if (text(form, "website", 100)) return { ok: true, message: "메일을 확인해 주세요." }; // 자동 입력 방지
  const email = teamKey(text(form, "email", 120));
  if (!EMAIL.test(email)) return { error: "이메일 주소를 확인해 주세요." };
  if (!mailEnabled()) return { error: "지금은 메일을 보낼 수 없습니다. 담당 멘토에게 문의해 주세요." };
  const store = getStore();
  if (!store) return { error: "지금은 처리하지 못했습니다. 잠시 뒤 다시 시도해 주세요." };
  const done: CompanyState = { ok: true, message: `${email} 주소로 로그인 링크를 보냈습니다. 메일함(스팸함 포함)을 확인해 주세요.` };
  try {
    // 명단·예약·그룹 신청·고객관리 어디에도 없는 주소는 보내지 않고 바로 알린다
    const known = await knownCompany(store, email);
    if (!known) return { error: "멘토링에 등록된 이메일이 아닙니다. 멘토에게 멘토링을 먼저 신청하신 후, 멘토링이 진행되면 이용 가능합니다. 신청할 때 적은 이메일이 맞는지도 확인해 주세요." };
    // 같은 주소로 2분 안에 다시 보내지 않는다 (PMF 링크와 같은 기록 표, 앞에 company: 를 붙인다)
    if (!(await store.allowPmfLink(`company:${email}`, 120))) return { ok: true, message: "방금 링크를 보냈습니다. 2분 뒤에 다시 요청할 수 있습니다." };
    const saved = await store.getCompany(email).catch(ifMissing(null));
    await mailCompanyLink({ to: email, name: saved?.person || known.person, url: `${await siteUrl()}${companyLinkPath(email)}` });
  } catch (error) {
    console.error("[company link]", error);
    return { error: "지금은 처리하지 못했습니다. 잠시 뒤 다시 시도해 주세요." };
  }
  return done;
}

export async function companyLogout() {
  await clearCompanySession();
  redirect("/mentoring/company");
}

/** 기업 정보 저장: 기업 정보 표에 저장하고, 함께한 멘토들의 고객 카드에도 회사·담당자·연락처·아이템을 반영한다 */
export async function saveCompanyInfo(_prev: CompanyState, form: FormData): Promise<CompanyState> {
  const email = await companySession();
  if (!email) return { error: "로그인이 끝났습니다. 다시 로그인해 주세요." };
  const store = getStore();
  if (!store) return { error: "지금은 저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요." };
  const website = text(form, "website_url", COMPANY_LIMITS.website);
  const c: CompanyProfile = {
    email,
    company: text(form, "company", COMPANY_LIMITS.company),
    person: text(form, "person", COMPANY_LIMITS.person),
    title: text(form, "title", COMPANY_LIMITS.title),
    phone: text(form, "phone", COMPANY_LIMITS.phone),
    item: text(form, "item", COMPANY_LIMITS.item),
    target: text(form, "target", COMPANY_LIMITS.target),
    website: website && !/^https?:\/\//.test(website) ? `https://${website}` : website,
    intro: String(form.get("intro") ?? "").trim().slice(0, COMPANY_LIMITS.intro),
    updated_at: "",
  };
  if (!c.person) return { error: "담당자 이름을 적어 주세요." };
  try {
    await store.saveCompany(c);
  } catch (e) {
    if (missingTable(e)) return { error: "지금은 기업 정보를 저장할 수 없습니다. 담당 멘토에게 알려 주세요." };
    console.error("[company save]", e);
    return { error: "저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요." };
  }
  // 함께한 멘토의 고객 카드에 반영 (멘토가 적은 메모·기록·태그는 건드리지 않는다)
  try {
    const { projects, single } = await companyOverview(store, email);
    const slugs = new Set([...projects.map((p) => p.mentor.slug), ...single.map((s) => s.mentor.slug)]);
    for (const slug of slugs) {
      // 멘토가 고객 이메일을 바꿨으면 예전 주소로 들어온 기업도 그 고객 카드에 반영한다
      const existing = (await store.listContacts(slug).catch(ifMissing([]))).find((x) => sameContact(x, email));
      await store.saveContact({
        id: existing?.id ?? randomUUID(),
        mentor: slug,
        kind: existing?.kind ?? (c.company ? "company" : "pre"),
        email: existing?.email ?? email,
        org: c.company,
        person: c.person,
        title: c.title,
        phone: c.phone,
        item: c.item,
        ...(existing ? {} : { tags: [], met: "", traits: "", address: "", expertise: "", extension: "", next_text: "", logs: [] }),
      });
    }
  } catch (e) {
    // 고객 표가 없거나 잠깐 실패해도 기업 정보는 이미 저장됐다
    console.error("[company contact sync]", e);
  }
  revalidatePath("/mentoring/company");
  return { ok: true, message: "저장했습니다." };
}

/**
 * 내 멘토링: 안내받은 프로젝트 비밀번호로 참가한다.
 * 이미 참가한 프로젝트면 그 시트를 열고, 공개 참가 프로젝트면 기업 정보로 명단에 넣은 뒤 연다.
 * 명단 전용 프로젝트는 멘토가 명단에 넣어야 한다.
 */
export async function joinWithPassword(_prev: CompanyState, form: FormData): Promise<CompanyState> {
  const email = await companySession();
  if (!email) return { error: "다시 로그인해 주세요." };
  const store = getStore();
  if (!store) return { error: "지금은 처리하지 못했습니다. 잠시 뒤 다시 시도해 주세요." };
  const password = String(form.get("password") ?? "");
  if (password.length < SCHEDULE_PASSWORD_MIN_LENGTH || password.length > SCHEDULE_PASSWORD_MAX_LENGTH) return { error: "비밀번호를 확인해 주세요." };
  // 비밀번호를 하나씩 대 보지 못하게 3초에 한 번만
  if (!(await store.allowPmfLink(`join:${email}`, 3))) return { error: "잠시 뒤 다시 눌러 주세요." };

  const key = teamKey(email);
  let target: Project | null = null;
  let mine = false;
  for (const p of await store.listProjects()) {
    if (p.status === "completed" || !p.password_hash) continue;
    if (!(await checkSchedulePassword(password, p.password_hash))) continue;
    const listed = (p.roster ?? []).some((r) => teamKey(r.email) === key);
    // 같은 비밀번호의 프로젝트가 여럿이면 이미 참가한 곳, 그다음 공개 참가인 곳을 고른다
    if (!target || listed || (!mine && joinModeOf(p) === "open" && joinModeOf(target) !== "open")) {
      target = p;
      mine = listed;
      if (listed) break;
    }
  }
  if (!target) return { error: "비밀번호가 맞는 진행 중인 프로젝트가 없습니다." };

  let index: number | null = null;
  const at = (target.roster ?? []).findIndex((r) => teamKey(r.email) === key);
  if (at >= 0) index = at;
  else {
    const booked = (await store.listBookings(target.mentor)).some((b) => b.project === target.id && teamKey(b.email) === key && (b.status === "requested" || b.status === "confirmed"));
    if (!booked) {
      if (joinModeOf(target) !== "open") return { error: JOIN_CLOSED };
      const c = await companyProfile(store, email);
      if (!c.person) return { error: "아래 기업 정보에 담당자 이름을 먼저 저장해 주세요." };
      try {
        const r = await joinRoster(store, target.id, { name: c.person, email, phone: c.phone, company: c.company, item: c.item });
        if (!r.ok) return { error: r.reason === "full" ? JOIN_FULL : r.reason === "closed" ? JOIN_CLOSED : "프로젝트를 찾지 못했습니다." };
        index = r.index;
      } catch (e) {
        console.error("[company join]", e);
        return { error: "참가하지 못했습니다. 잠시 뒤 다시 시도해 주세요." };
      }
      revalidateMentoring();
    }
  }
  await setScheduleAccessCookie(accessKey(target.mentor, target.id), target.password_hash!);
  redirect(`/mentoring/mentors/${target.mentor}?sheet=p-${target.id}${index !== null ? `&me=${index}` : ""}`);
}
