"use server";

import { headers } from "next/headers";
import { companyLinkPath } from "@/lib/mentoring/company-access";
import { mentorLoginConfigured, mentorMailLinkPath } from "@/lib/mentoring/auth";
import { teamKey } from "@/lib/mentoring/config";
import { COMPANY_LIMITS, emptyCompany } from "@/lib/mentoring/company";
import { mailCompanyLink, mailCompanyWelcome, mailEnabled, mailMentorLogin, mailOrgLink, mailSignupRequest } from "@/lib/mentoring/mail";
import { rolesForEmail } from "@/lib/mentoring/member";
import { orgLinkPath, orgProjects } from "@/lib/mentoring/org-access";
import { siteUrl } from "@/lib/mentoring/site";
import { getStore } from "@/lib/mentoring/store";
import { clientIp, rateLimiter } from "@/lib/site/rate-limit";

export type MemberState = { error?: string; message?: string; unknown?: boolean };

const EMAIL = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;
const text = (form: FormData, name: string, max: number) => String(form.get(name) ?? "").trim().slice(0, max);
const overIp = rateLimiter(10 * 60 * 1000);
const MENTOR_LINK_MINUTES = 30;

async function guard(form: FormData, email: string): Promise<MemberState | null> {
  if (text(form, "website", 100)) return { message: "메일을 확인해 주세요." }; // 자동 입력 방지
  if (!EMAIL.test(email)) return { error: "이메일 주소를 확인해 주세요." };
  if (!mailEnabled()) return { error: "지금은 메일을 보낼 수 없습니다. 잠시 뒤 다시 시도해 주세요." };
  if (overIp(`ip:${clientIp(await headers())}`, 12)) return { error: "잠시 뒤에 다시 시도해 주세요." };
  return null;
}

/**
 * 하나의 로그인 문: 이메일을 받아 그 이메일로 들어갈 수 있는 워크스페이스마다 로그인 링크를 보낸다.
 * 멘토 · 기관 · 기업 중 여러 역할이면 역할마다 메일이 간다.
 */
export async function requestLogin(_prev: MemberState, form: FormData): Promise<MemberState> {
  const email = teamKey(text(form, "email", 120));
  const stop = await guard(form, email);
  if (stop) return stop;
  const store = getStore();
  if (!store) return { error: "지금은 처리하지 못했습니다. 잠시 뒤 다시 시도해 주세요." };
  try {
    const roles = await rolesForEmail(email);
    if (!roles.mentor && !roles.org && !roles.company) {
      return { unknown: true, error: "가입된 이메일이 아니에요. 회원가입을 먼저 해 주세요. 멘토링을 신청할 때 적은 이메일이 있다면 그 주소로 다시 시도해 주세요." };
    }
    // 같은 주소로 2분 안에 다시 보내지 않는다 (PMF 링크와 같은 기록 표)
    if (!(await store.allowPmfLink(`login:${email}`, 120))) return { message: "방금 로그인 링크를 보냈습니다. 2분 뒤에 다시 요청할 수 있습니다." };
    const site = await siteUrl();
    const sent: string[] = [];
    if (roles.mentor && mentorLoginConfigured()) {
      const path = mentorMailLinkPath(roles.mentor, MENTOR_LINK_MINUTES * 60, `/mentoring/admin?tab=inquiries&mentor=${encodeURIComponent(roles.mentor.slug)}`);
      if (path) {
        await mailMentorLogin({ to: email, mentor: roles.mentor.slug, name: roles.mentor.name, url: `${site}${path}`, minutes: MENTOR_LINK_MINUTES });
        sent.push("멘토");
      }
    }
    if (roles.org) {
      const first = (await orgProjects(email))[0];
      await mailOrgLink({ to: email, name: first?.manager.name ?? "", url: `${site}${orgLinkPath(email)}` });
      sent.push("기관");
    }
    if (roles.company) {
      await mailCompanyLink({ to: email, name: roles.companyName, url: `${site}${companyLinkPath(email)}` });
      sent.push("기업");
    }
    if (!sent.length) return { error: "지금은 로그인 메일을 보낼 수 없습니다. 운영자에게 문의해 주세요." };
    const which = sent.length > 1 ? ` (${sent.join(" · ")} 워크스페이스, 메일 ${sent.length}통)` : "";
    return { message: `${email} 주소로 로그인 링크를 보냈습니다${which}. 메일함(스팸함 포함)에서 버튼을 눌러 주세요.` };
  } catch (error) {
    console.error("[member login]", error);
    return { error: "지금은 처리하지 못했습니다. 잠시 뒤 다시 시도해 주세요." };
  }
}

/** 기업·예비창업 회원가입: 기업 정보를 저장하고 가입을 마치는 로그인 링크를 보낸다 */
export async function signupCompany(_prev: MemberState, form: FormData): Promise<MemberState> {
  const email = teamKey(text(form, "email", 120));
  const stop = await guard(form, email);
  if (stop) return stop;
  const person = text(form, "person", COMPANY_LIMITS.person);
  if (!person) return { error: "이름을 적어 주세요." };
  if (form.get("agree") !== "on") return { error: "개인정보 수집·이용에 동의해 주세요." };
  const store = getStore();
  if (!store) return { error: "지금은 처리하지 못했습니다. 잠시 뒤 다시 시도해 주세요." };
  try {
    if (!(await store.allowPmfLink(`login:${email}`, 120))) return { message: "방금 메일을 보냈습니다. 2분 뒤에 다시 요청할 수 있습니다." };
    const roles = await rolesForEmail(email);
    const site = await siteUrl();
    if (roles.company) {
      // 이미 가입했거나 멘토링에 참여한 주소: 기록은 그대로 두고 로그인 링크만 보낸다
      await mailCompanyLink({ to: email, name: roles.companyName || person, url: `${site}${companyLinkPath(email)}` });
      return { message: `이미 등록된 이메일이에요. 지난 멘토링 기록이 그대로 이어집니다. ${email} 주소로 로그인 링크를 보냈습니다.` };
    }
    await store.saveCompany({
      ...emptyCompany(email),
      person,
      company: text(form, "company", COMPANY_LIMITS.company),
      phone: text(form, "phone", COMPANY_LIMITS.phone),
      item: text(form, "item", COMPANY_LIMITS.item),
      updated_at: new Date().toISOString(),
    });
    await mailCompanyWelcome({ to: email, name: person, url: `${site}${companyLinkPath(email)}` });
    return { message: `${email} 주소로 가입 확인 메일을 보냈습니다. 메일의 '가입 마치고 들어가기'를 누르면 기업 워크스페이스로 들어갑니다.` };
  } catch (error) {
    console.error("[company signup]", error);
    return { error: "지금은 처리하지 못했습니다. 잠시 뒤 다시 시도해 주세요." };
  }
}

/** 멘토·기관 가입 신청: 원장님께 알리고, 승인(기존 관리 화면에서 등록)되면 로그인할 수 있다 */
export async function signupApplication(_prev: MemberState, form: FormData): Promise<MemberState> {
  const email = teamKey(text(form, "email", 120));
  const stop = await guard(form, email);
  if (stop) return stop;
  const kind = form.get("kind") === "org" ? "org" : "mentor";
  const name = text(form, "name", 40);
  const org = text(form, "org", 80);
  if (!name || !org) return { error: kind === "org" ? "이름과 기관명을 적어 주세요." : "이름과 소속을 적어 주세요." };
  if (form.get("agree") !== "on") return { error: "개인정보 수집·이용에 동의해 주세요." };
  const store = getStore();
  if (!store) return { error: "지금은 처리하지 못했습니다. 잠시 뒤 다시 시도해 주세요." };
  try {
    const roles = await rolesForEmail(email);
    if ((kind === "mentor" && roles.mentor) || (kind === "org" && roles.org)) {
      return { message: "이미 등록된 이메일이에요. 로그인 화면에서 이메일을 적으면 바로 들어갈 수 있습니다." };
    }
    if (!(await store.allowPmfLink(`signup:${kind}:${email}`, 600))) return { message: "가입 신청을 이미 받았습니다. 승인되면 메일로 알려 드릴게요." };
    await mailSignupRequest({ kind, name, email, org, phone: text(form, "phone", 30), title: text(form, "title", 40), note: text(form, "note", 1000) });
    return { message: "가입 신청을 받았습니다. 운영자가 확인하고 승인하면, 로그인 화면에서 이 이메일로 들어올 수 있습니다." };
  } catch (error) {
    console.error("[member signup request]", error);
    return { error: "지금은 처리하지 못했습니다. 잠시 뒤 다시 시도해 주세요." };
  }
}
