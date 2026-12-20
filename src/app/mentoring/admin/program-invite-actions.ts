"use server";

import { revalidatePath } from "next/cache";
import { findMentor } from "@/content/mentors";
import { canManageMentor } from "@/lib/mentoring/auth";
import { mailEnabled, mailProgramNotice } from "@/lib/mentoring/mail";
import { site } from "@/lib/mentoring/mails/layout";
import { getStore } from "@/lib/mentoring/store";
import { customKey } from "@/lib/site/custom-events";
import { answerInvite, type InviteRole } from "@/lib/site/org-programs";
import { siteSettings } from "@/lib/site/settings";

export type InviteAnswerResult = { ok?: boolean; error?: string; message?: string };

/**
 * 멘토가 기관 프로그램 초대에 답한다. 수락하면 연사 · 멘토단에 들어가 프로그램 페이지에 보이고 요청을 받는다.
 * 답은 프로그램을 연 기관 담당자에게 메일로 알린다.
 */
export async function answerProgramInvite(mentor: string, slug: string, role: InviteRole, accept: boolean): Promise<InviteAnswerResult> {
  if (!(await canManageMentor(String(mentor ?? "")))) return { error: "권한이 없습니다. 다시 로그인해 주세요." };
  const store = getStore();
  if (!store) return { error: "지금은 저장하지 못합니다." };
  const key = customKey(String(slug ?? ""));
  const record = (await siteSettings(true)).events.get(key)?.custom;
  if (!record) return { error: "프로그램을 찾지 못했습니다. 새로고침해 주세요." };
  const now = new Date().toISOString();
  const invites = answerInvite(record.invites ?? [], mentor, role === "speaker" ? "speaker" : "mentor", accept, now);
  if (!invites) return { error: "이미 답한 초대입니다. 새로고침해 주세요." };
  const list = role === "speaker" ? "speakers" : "mentors";
  const event = accept && !record.event[list].includes(mentor) ? { ...record.event, [list]: [...record.event[list], mentor] } : record.event;
  try {
    await store.saveSiteOverride("event", key, { custom: { ...record, event, invites, updated_by: mentor, updated_at: now } });
  } catch (e) {
    console.error("[program invite answer]", e);
    return { error: "저장하지 못했습니다. 잠시 뒤 다시 해 주세요." };
  }
  await siteSettings(true);
  for (const p of ["/mentoring/admin", "/mentoring/org", "/mentoring/site", "/onair"]) revalidatePath(p);
  revalidatePath("/events/[slug]", "page");
  const name = findMentor(mentor)?.name ?? mentor;
  if (record.owner && mailEnabled()) {
    const title = [record.event.titleLead, record.event.title, record.event.subtitle].filter(Boolean).join(" ");
    await mailProgramNotice({
      to: record.owner.email,
      name: record.owner.name,
      subject: `${name} 멘토가 ${title} 초대를 ${accept ? "수락" : "거절"}했습니다`,
      title: "멘토 초대 답변",
      text: accept
        ? `${name} 멘토가 '${title}' ${role === "speaker" ? "연사" : "멘토단"} 초대를 수락했습니다.\n이제 프로그램 페이지에 멘토님이 보입니다.`
        : `${name} 멘토가 '${title}' ${role === "speaker" ? "연사" : "멘토단"} 초대를 거절했습니다.\n필요하면 다른 멘토를 골라 초대해 주세요.`,
      url: `${site()}/mentoring/org`,
      button: "기관 워크스페이스 열기",
    }).catch((e) => console.error("[program invite answer mail]", e));
  }
  return { ok: true, message: accept ? "수락했습니다. 프로그램 페이지에 보입니다." : "거절했습니다." };
}
