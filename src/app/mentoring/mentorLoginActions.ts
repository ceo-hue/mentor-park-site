"use server";

import { redirect } from "next/navigation";
import { checkMentorPassword, clearAdminCookie, mentorLoginEnabled, setMentorSession } from "@/lib/mentoring/auth";
import { getStore } from "@/lib/mentoring/store";
import { findMentor } from "@/content/mentors";
import type { FormState } from "@/lib/mentoring/form";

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
  redirect("/mentoring/admin");
}
