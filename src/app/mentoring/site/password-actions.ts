"use server";

import { revalidatePath } from "next/cache";
import { findMentor } from "@/content/mentors";
import { mentorLoginConfigured, setMentorSession, siteAdminAccess } from "@/lib/mentoring/auth";
import { hashMentorPassword, MENTOR_PASSWORD_LIMITS, storedMentorPasswords } from "@/lib/mentoring/mentor-passwords";
import { getStore, missingTable } from "@/lib/mentoring/store";
import type { SiteActionResult } from "./actions";

/**
 * 사이트 관리 → 멘토: 멘토 로그인 비밀번호를 정하거나 지운다.
 * 원래 글자는 저장하지 않는다 (바꾼 값만). 바꾸면 그 멘토의 예전 로그인은 풀린다.
 * 관리자 자신의 비밀번호를 바꾸면, 지금 이 화면의 로그인은 새 비밀번호로 이어 준다.
 */
async function prepare(slug: string) {
  const access = await siteAdminAccess();
  if (!access) return { error: "권한이 없습니다. 다시 로그인해 주세요." } as const;
  const mentor = findMentor(String(slug ?? ""));
  if (!mentor) return { error: "없는 멘토입니다." } as const;
  const store = getStore();
  if (!store) return { error: "저장소가 연결되지 않았습니다." } as const;
  return { access, mentor, store } as const;
}

async function finish(work: () => Promise<void>, self: boolean, mentor: NonNullable<ReturnType<typeof findMentor>>, message: string): Promise<SiteActionResult> {
  try {
    await work();
  } catch (e) {
    if (missingTable(e)) return { error: "비밀번호 표가 아직 없습니다. supabase/mentor_passwords.sql을 먼저 실행해 주세요." };
    console.error("[mentor password]", e);
    return { error: "저장하지 못했습니다. 잠시 뒤 다시 해 주세요." };
  }
  // 이 서버의 기억을 바로 새로 (다른 서버는 30초 안에)
  await storedMentorPasswords(true);
  if (self) await setMentorSession(mentor).catch(() => {});
  revalidatePath("/mentoring/site");
  return { ok: true, message };
}

export async function setMentorPassword(slug: string, password: string): Promise<SiteActionResult> {
  const r = await prepare(slug);
  if ("error" in r) return { error: r.error };
  if (!mentorLoginConfigured()) return { error: "멘토 로그인 설정(MENTOR_LOGIN_SECRET)이 없어 비밀번호를 쓸 수 없습니다." };
  const pw = typeof password === "string" ? password : "";
  if (pw.length < MENTOR_PASSWORD_LIMITS.min) return { error: `비밀번호는 ${MENTOR_PASSWORD_LIMITS.min}자 이상으로 정해 주세요.` };
  if (pw.length > MENTOR_PASSWORD_LIMITS.max) return { error: `비밀번호는 ${MENTOR_PASSWORD_LIMITS.max}자까지 쓸 수 있습니다.` };
  if (/^\s|\s$/.test(pw)) return { error: "비밀번호 앞뒤에는 빈칸을 넣을 수 없습니다." };
  const hash = await hashMentorPassword(pw);
  const self = r.access.self?.slug === r.mentor.slug;
  return finish(() => r.store.saveMentorPassword(r.mentor.slug, hash), self, r.mentor, `${r.mentor.name} 멘토의 비밀번호를 정했습니다. 멘토에게 알려 주세요.`);
}

export async function clearMentorPassword(slug: string): Promise<SiteActionResult> {
  const r = await prepare(slug);
  if ("error" in r) return { error: r.error };
  const self = r.access.self?.slug === r.mentor.slug;
  if (self) return { error: "지금 로그인한 자신의 비밀번호는 지울 수 없습니다. 새 비밀번호로 바꿔 주세요." };
  return finish(() => r.store.saveMentorPassword(r.mentor.slug, null), false, r.mentor, `${r.mentor.name} 멘토의 사이트 관리 비밀번호를 지웠습니다.`);
}
