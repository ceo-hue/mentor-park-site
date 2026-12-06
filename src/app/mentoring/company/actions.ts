"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { teamKey } from "@/lib/mentoring/config";
import { COMPANY_LIMITS, type CompanyProfile } from "@/lib/mentoring/company";
import { clearCompanySession, companyLinkPath, companyOverview, companySession, knownCompany } from "@/lib/mentoring/company-access";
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
  const done: CompanyState = { ok: true, message: `${email} 주소가 멘토링에 참여한 주소라면 로그인 링크를 보냈습니다. 메일함(스팸함 포함)을 확인해 주세요.` };
  try {
    const known = await knownCompany(store, email);
    if (!known) return done;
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
      const existing = (await store.listContacts(slug).catch(ifMissing([]))).find((x) => teamKey(x.email) === email);
      await store.saveContact({
        id: existing?.id ?? randomUUID(),
        mentor: slug,
        kind: existing?.kind ?? (c.company ? "company" : "pre"),
        email,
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
