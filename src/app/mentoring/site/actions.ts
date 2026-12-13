"use server";

import { revalidatePath } from "next/cache";
import { events } from "@/content/events";
import { findMentor } from "@/content/mentors";
import { siteAdminAccess } from "@/lib/mentoring/auth";
import { COMPANY_LIMITS, type CompanyProfile } from "@/lib/mentoring/company";
import { teamKey } from "@/lib/mentoring/config";
import { getStore, missingTable } from "@/lib/mentoring/store";
import { surveyRecord } from "@/lib/site/event-records";
import { companyWroteLast, defaultSurveyMode, isDate, surveyKey, type SiteOverrideData, type SurveyMode } from "@/lib/site/overrides";
import { sanitizeSurvey } from "@/lib/site/survey";
import { siteSettings } from "@/lib/site/settings";

/** 사이트 관리 화면의 저장 동작. 모두 관리자(비밀번호) 또는 사이트 관리자 멘토만 */
export type SiteActionResult = { ok?: boolean; error?: string; message?: string };

const DENIED = { error: "권한이 없습니다. 다시 로그인해 주세요." };
const NO_STORE = { error: "저장소가 연결되지 않았습니다." };
const NO_TABLE = { error: "사이트 관리 표가 아직 없습니다. supabase/site_admin.sql을 먼저 실행해 주세요." };
const FAILED = { error: "저장하지 못했습니다. 잠시 뒤 다시 해 주세요." };

async function ready(): Promise<{ denied: SiteActionResult } | { store: NonNullable<ReturnType<typeof getStore>> }> {
  if (!(await siteAdminAccess())) return { denied: DENIED };
  const store = getStore();
  if (!store) return { denied: NO_STORE };
  return { store };
}

function refresh() {
  revalidatePath("/mentoring/site");
  revalidatePath("/mentoring/mentors");
  revalidatePath("/mentoring/mentors/[slug]", "page");
  revalidatePath("/events/[slug]", "page");
}

async function saving(work: () => Promise<void>, message: string): Promise<SiteActionResult> {
  try {
    await work();
  } catch (e) {
    if (missingTable(e)) return NO_TABLE;
    console.error("[site admin save]", e);
    return FAILED;
  }
  // 이 서버의 공개 설정 기억을 바로 새로 (다른 서버는 15초 안에)
  await siteSettings(true);
  refresh();
  return { ok: true, message };
}

/** 멘토를 멘토 소개 목록에서 숨기거나 다시 보인다 */
export async function setMentorHidden(slug: string, hidden: boolean): Promise<SiteActionResult> {
  const r = await ready();
  if ("denied" in r) return r.denied;
  const m = findMentor(slug);
  if (!m) return { error: "없는 멘토입니다." };
  return saving(() => r.store.saveSiteOverride("mentor", m.slug, hidden ? { hidden: true } : null), hidden ? `${m.name} 멘토를 목록에서 숨겼습니다.` : `${m.name} 멘토를 다시 보입니다.`);
}

/**
 * 행사 공개 설정: hidden이면 행사 페이지를 닫고 안내에서 뺀다.
 * featuredUntil은 멘토 목록 위 안내 마지막 날 (null이면 코드에 적힌 날로)
 */
export async function setEventSettings(slug: string, input: { hidden: boolean; featuredUntil: string | null; surveyMode?: SurveyMode }): Promise<SiteActionResult> {
  const r = await ready();
  if ("denied" in r) return r.denied;
  const e = events.find((x) => x.slug === slug);
  if (!e) return { error: "없는 행사입니다." };
  if (input.featuredUntil !== null && !isDate(input.featuredUntil)) return { error: "안내 마지막 날을 날짜로 골라 주세요." };
  const data: SiteOverrideData = {};
  if (input.hidden) data.hidden = true;
  if (input.featuredUntil && input.featuredUntil !== e.featuredUntil) data.featured_until = input.featuredUntil;
  if (input.surveyMode === "link" && !(e.wrapUp?.survey && e.wrapUp.surveyQr)) return { error: "이 행사에는 구글 · 네이버 설문 링크가 없습니다." };
  if ((input.surveyMode === "site" || input.surveyMode === "link") && input.surveyMode !== defaultSurveyMode(e)) data.survey_mode = input.surveyMode;
  const empty = !data.hidden && !data.featured_until && !data.survey_mode;
  return saving(() => r.store.saveSiteOverride("event", e.slug, empty ? null : data), input.hidden ? "행사를 닫았습니다. 행사 페이지와 안내가 보이지 않습니다." : "행사 설정을 저장했습니다.");
}

/** 행사 설문 요약을 저장하거나(summary) 지운다(null). 브라우저에서 만든 요약을 다시 걸러서 저장한다 */
export async function saveEventSurvey(slug: string, summary: unknown | null): Promise<SiteActionResult> {
  const r = await ready();
  if ("denied" in r) return r.denied;
  const e = events.find((x) => x.slug === slug);
  if (!e) return { error: "없는 행사입니다." };
  // 같은 기록에 있는 실제 참석 인원은 그대로 둔다
  const keep = async () => {
    const { attendance } = await surveyRecord(r.store, e.slug);
    return attendance ? { attendance } : {};
  };
  if (summary === null)
    return saving(async () => {
      const rest = await keep();
      await r.store.saveSiteOverride("event", surveyKey(e.slug), rest.attendance ? rest : null);
    }, "설문 요약을 지웠습니다.");
  const clean = sanitizeSurvey(summary);
  if (!clean) return { error: "설문 요약이 너무 크거나 모양이 맞지 않습니다. 파일을 다시 확인해 주세요." };
  if (!clean.questions.length) return { error: "파일에서 질문을 찾지 못했습니다. 첫 줄에 질문 제목이 있는지 확인해 주세요." };
  return saving(async () => r.store.saveSiteOverride("event", surveyKey(e.slug), { ...(await keep()), survey: clean }), `설문 응답 ${clean.responses}개를 요약해 저장했습니다.`);
}

const text = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);

/** 기업 정보 고치기 (기업이 직접 적는 정보와 같은 칸) */
export async function saveCompanyAdmin(email: string, fields: Partial<Record<keyof typeof COMPANY_LIMITS, string>>): Promise<SiteActionResult> {
  const r = await ready();
  if ("denied" in r) return r.denied;
  const key = teamKey(String(email ?? ""));
  if (!key.includes("@") || key.length > 120) return { error: "이메일이 올바르지 않습니다." };
  const website = text(fields.website, COMPANY_LIMITS.website);
  const c: CompanyProfile = {
    email: key,
    company: text(fields.company, COMPANY_LIMITS.company),
    person: text(fields.person, COMPANY_LIMITS.person),
    title: text(fields.title, COMPANY_LIMITS.title),
    phone: text(fields.phone, COMPANY_LIMITS.phone),
    item: text(fields.item, COMPANY_LIMITS.item),
    target: text(fields.target, COMPANY_LIMITS.target),
    website: website && !/^https?:\/\//i.test(website) ? `https://${website}` : website,
    intro: text(fields.intro, COMPANY_LIMITS.intro),
    updated_at: "",
  };
  if (!c.company && !c.person) return { error: "회사 이름이나 담당자 이름을 적어 주세요." };
  // 고치기 전: 기업이 직접 마지막으로 저장한 때 (관리자가 고친 것은 '기업이 적음'으로 세지 않는다)
  const before = await r.store.getCompany(key).catch(() => null);
  const mark = (await siteSettings(true)).companies.get(key);
  const companyAt = !before ? null : companyWroteLast(before.updated_at, mark) ? before.updated_at : (mark?.company_at ?? null);
  try {
    await r.store.saveCompany(c);
  } catch (e) {
    if (missingTable(e)) return { error: "기업 정보 표가 아직 없습니다. supabase/mentor_companies.sql을 먼저 실행해 주세요." };
    console.error("[site admin company]", e);
    return FAILED;
  }
  // 표시가 없어도(설정 표를 만들기 전) 기업 정보는 이미 저장됐다
  await r.store.saveSiteOverride("company", key, { admin_at: new Date().toISOString(), company_at: companyAt }).catch((e) => {
    if (!missingTable(e)) console.error("[site admin company mark]", e);
  });
  await siteSettings(true);
  revalidatePath("/mentoring/site");
  revalidatePath("/mentoring/company");
  return { ok: true, message: "기업 정보를 저장했습니다." };
}
