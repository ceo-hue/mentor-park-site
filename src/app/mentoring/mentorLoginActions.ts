"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { checkMentorPassword, clearAdminCookie, mentorLoginConfigured, mentorLoginEmail, mentorLoginEnabled, mentorMailLinkPath, setMentorSession } from "@/lib/mentoring/auth";
import { getStore, mentorsReady } from "@/lib/mentoring/store";
import { findMentor } from "@/content/mentors";
import type { FormState } from "@/lib/mentoring/form";
import { mailEnabled, mailMentorLogin } from "@/lib/mentoring/mail";
import { siteUrl } from "@/lib/mentoring/site";
import { clientIp, rateLimiter } from "@/lib/site/rate-limit";

export async function mentorLogin(_previous: FormState, form: FormData): Promise<FormState> {
  const selected = form.get("mentor");
  const mentor = findMentor(typeof selected === "string" ? selected : undefined);
  if (!mentor) return { error: "로그인할 멘토를 선택해 주세요." };

  const password = form.get("password");
  if (typeof password !== "string" || password.length === 0 || password.length > 128) return { error: "비밀번호를 확인해 주세요." };

  if (!(await mentorLoginEnabled(mentor.slug))) return { error: "이 멘토의 로그인 비밀번호가 아직 설정되지 않았습니다." };
  const store = getStore();
  if (!store) return { error: "멘토 로그인을 준비 중입니다. 잠시 후 다시 시도해 주세요." };

  const valid = await checkMentorPassword(mentor.slug, password);
  try {
    if (!(await store.allowMentorLoginAttempt(mentor.slug, valid))) {
      return { error: "로그인 시도 횟수를 초과했습니다. 15분 후 다시 시도해 주세요." };
    }
  } catch {
    return { error: "로그인을 확인할 수 없습니다. 잠시 후 다시 시도해 주세요." };
  }
  if (!valid) return { error: "비밀번호가 맞지 않습니다." };

  await setMentorSession(mentor);
  await clearAdminCookie();
  // 로그인 화면에서 들어오면 다른 회원처럼 창업자 공간으로
  redirect(form.get("next") === "/universe" ? "/universe" : "/mentoring/admin");
}

/** 메일로 받는 로그인 링크는 30분 동안 쓸 수 있다 */
const LINK_MINUTES = 30;
/** 같은 주소(IP)에서 10분에 10번까지 */
const overLinks = rateLimiter(10 * 60_000);

/** 이메일 주소를 다 보이지 않게: h***@naver.com */
const masked = (email: string) => {
  const [name, domain] = email.split("@");
  return `${name.slice(0, 1)}***@${domain}`;
};

/** 비밀번호 대신 멘토가 등록한 이메일로 로그인 링크를 보낸다 (링크는 그 멘토 메일함으로만 간다) */
export async function requestMentorLoginLink(_previous: FormState & { message?: string }, form: FormData): Promise<FormState & { message?: string }> {
  const selected = form.get("mentor");
  await mentorsReady();
  const mentor = findMentor(typeof selected === "string" ? selected : undefined);
  if (!mentor) return { error: "로그인할 멘토를 선택해 주세요." };
  const email = mentorLoginEmail(mentor);
  if (!email) return { error: `${mentor.name} 멘토는 등록된 개인 이메일이 없어 메일 로그인을 쓸 수 없습니다. 운영자에게 이메일 등록을 요청해 주세요.` };
  if (!mentorLoginConfigured() || !mailEnabled()) return { error: "지금은 로그인 메일을 보낼 수 없습니다. 운영자에게 문의해 주세요." };
  if (overLinks(`ip:${clientIp(await headers())}`, 10)) return { error: "잠시 뒤에 다시 시도해 주세요." };
  const store = getStore();
  if (!store) return { error: "지금은 처리하지 못했습니다. 잠시 뒤 다시 시도해 주세요." };
  try {
    // 같은 멘토에게 2분 안에 다시 보내지 않는다 (PMF 링크와 같은 기록 표, 앞에 mentor-login: 을 붙인다)
    if (!(await store.allowPmfLink(`mentor-login:${mentor.slug}`, 120))) {
      return { message: `방금 ${masked(email)} 주소로 링크를 보냈습니다. 메일함을 확인해 주세요. 2분 뒤에 다시 요청할 수 있습니다.` };
    }
    const path = mentorMailLinkPath(mentor, LINK_MINUTES * 60, form.get("next") === "/universe" ? "/universe" : `/mentoring/admin?tab=inquiries&mentor=${encodeURIComponent(mentor.slug)}`);
    if (!path) return { error: "지금은 로그인 메일을 보낼 수 없습니다. 운영자에게 문의해 주세요." };
    await mailMentorLogin({ to: email, mentor: mentor.slug, name: mentor.name, url: `${await siteUrl()}${path}`, minutes: LINK_MINUTES });
  } catch (error) {
    console.error("[mentor login link]", error);
    return { error: "지금은 처리하지 못했습니다. 잠시 뒤 다시 시도해 주세요." };
  }
  return { message: `${masked(email)} 주소로 로그인 링크를 보냈습니다. 메일함(스팸함 포함)에서 '관리페이지 열기'를 눌러 주세요.` };
}
