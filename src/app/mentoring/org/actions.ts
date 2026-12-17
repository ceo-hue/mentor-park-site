"use server";

import { redirect } from "next/navigation";
import { clearOrgSession } from "@/lib/mentoring/org-access";

export async function orgLogout() {
  await clearOrgSession();
  redirect("/mentoring/login");
}
