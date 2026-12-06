"use server";

import { redirect } from "next/navigation";
import { checkPassword, clearAdminCookie, clearMentorSession, setAdminCookie } from "@/lib/mentoring/auth";
import { type FormState } from "@/lib/mentoring/form";

/** 관리자 로그인·로그아웃 */

export async function adminLogin(_prev: FormState, form: FormData): Promise<FormState> {
  if (!checkPassword(String(form.get("password") ?? ""))) return { error: "비밀번호가 맞지 않습니다." };
  await setAdminCookie();
  await clearMentorSession();
  redirect("/mentoring/admin");
}

export async function managementLogout() {
  await clearAdminCookie();
  await clearMentorSession();
  redirect("/mentoring/mentors");
}
