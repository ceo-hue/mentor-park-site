"use server";

import { redirect } from "next/navigation";
import { clearAdminCookie, clearMentorSession } from "@/lib/mentoring/auth";
import { clearCompanySession } from "@/lib/mentoring/company-access";
import { clearOrgSession } from "@/lib/mentoring/org-access";

/** 어느 역할로 들어왔든 한 번에 로그아웃하고 홈으로 */
export async function memberLogout() {
  await Promise.all([clearAdminCookie(), clearMentorSession(), clearCompanySession(), clearOrgSession()]);
  redirect("/");
}
