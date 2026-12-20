"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { teamKey } from "@/lib/mentoring/config";
import { clearOrgSession, orgPrograms, orgProjects, orgSession } from "@/lib/mentoring/org-access";
import { siteSettings } from "@/lib/site/settings";
import { orgAccountKey } from "@/lib/site/org-programs";
import { getStore } from "@/lib/mentoring/store";

export async function orgLogout() {
  await clearOrgSession();
  redirect("/mentoring/login");
}

export type OrgInfoState = { error?: string; message?: string };

const field = (form: FormData, name: string, max: number) => String(form.get(name) ?? "").trim().slice(0, max);

/**
 * 기관 담당자가 자기 이름 · 기관 · 직함을 고친다.
 * 담당자로 등록된 모든 멘토링의 담당자 정보가 함께 바뀐다 (이메일은 아이디라 그대로).
 */
export async function saveOrgInfo(_prev: OrgInfoState, form: FormData): Promise<OrgInfoState> {
  const email = await orgSession();
  if (!email) return { error: "로그인이 끝났습니다. 다시 로그인해 주세요." };
  const store = getStore();
  if (!store) return { error: "지금은 저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요." };
  const name = field(form, "name", 40);
  const org = field(form, "org", 80);
  const title = field(form, "title", 40);
  if (!name) return { error: "담당자 이름을 적어 주세요." };
  const [list, programs] = await Promise.all([orgProjects(email), orgPrograms(email)]);
  const account = (await siteSettings(true)).companies.get(orgAccountKey(email))?.org_account;
  if (!list.length && !programs.length && !account) return { error: "맡은 프로그램이 없어 저장할 곳이 없습니다." };
  try {
    const settings = await siteSettings(true);
    for (const { event } of programs) {
      const before = settings.events.get(event.slug) ?? {};
      const reporters = (before.reporters ?? []).map((r) => (teamKey(r.email) === teamKey(email) ? { ...r, name, org: org || undefined, title: title || undefined } : r));
      await store.saveSiteOverride("event", event.slug, { ...before, reporters });
    }
    if (account) await store.saveSiteOverride("company", orgAccountKey(email), { org_account: { ...account, name, org, title } });
    await siteSettings(true);
    for (const { project } of list) {
      const managers = (project.managers ?? []).map((m) =>
        teamKey(m.email) === teamKey(email) ? { ...m, name, org: org || undefined, title: title || undefined } : m);
      await store.updateProject(project.id, { managers }, project.mentor);
    }
  } catch {
    return { error: "저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요." };
  }
  revalidatePath("/mentoring/org");
  return { message: "내 정보를 저장했습니다. 맡은 프로그램 보고서에도 같이 바뀝니다." };
}
