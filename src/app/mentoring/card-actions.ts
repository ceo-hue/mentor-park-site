"use server";

import { optionalIssue } from "@/lib/legal";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { findMentor } from "@/content/mentors";
import { readReceivedCard } from "@/lib/mentoring/card";
import { todayKST } from "@/lib/mentoring/config";
import { pushToMentor } from "@/lib/mentoring/push";
import { getStore, mentorsReady } from "@/lib/mentoring/store";

/** 디지털 명함의 '내 명함도 남기기': 남긴 사람을 멘토의 고객관리에 넣고 멘토에게 알린다 */

export type CardExchangeState = { error?: string; ok?: boolean };

const text = (form: FormData, name: string) => {
  const v = form.get(name);
  return typeof v === "string" ? v.trim() : "";
};

export async function leaveCard(slug: string, _state: CardExchangeState, form: FormData): Promise<CardExchangeState> {
  if (text(form, "website")) return { error: "요청을 처리하지 못했습니다." }; // 자동 입력 방지
  const opened = Number(text(form, "opened"));
  if (!opened || Date.now() - opened < 2500) return { error: "잠시 후 다시 보내 주세요." };
  await mentorsReady();
  const mentor = findMentor(slug);
  if (!mentor) return { error: "명함을 다시 열어 주세요." };
  if (form.get("consent") !== "on") return { error: "정보 사용 안내에 동의해 주세요." };
  const optionalError = optionalIssue(form,"card");
  if (optionalError) return optionalError;
  const card = readReceivedCard((name) => text(form, name));
  if ("error" in card) return { error: card.error };
  const store = getStore();
  if (!store) return { error: "지금은 명함을 받을 수 없습니다. 잠시 후 다시 시도해 주세요." };

  const at = new Date().toISOString();
  const log = { id: randomUUID(), at, text: `디지털 명함으로 연락처를 남겼습니다${card.memo ? ` · "${card.memo}"` : ""}` };
  try {
    const contacts = await store.listContacts(mentor.slug);
    const existing = contacts.find((c) => c.email.toLowerCase() === card.email || (c.old_emails ?? []).some((e) => e.toLowerCase() === card.email));
    if (existing) {
      // 이미 아는 사람: 비어 있는 칸만 채우고 기록을 남긴다
      await store.saveContact({
        id: existing.id,
        mentor: mentor.slug,
        kind: existing.kind,
        email: existing.email,
        org: existing.org || card.org,
        person: existing.person || card.name,
        title: existing.title || card.title,
        phone: existing.phone || card.phone,
        logs: [...(existing.logs ?? []), log].slice(-300),
      });
    } else {
      await store.saveContact({
        id: randomUUID(),
        mentor: mentor.slug,
        kind: "company",
        email: card.email,
        org: card.org,
        person: card.name,
        title: card.title,
        phone: card.phone,
        met: `디지털 명함 교환 (${todayKST()})`,
        logs: [log],
      });
    }
  } catch (e) {
    console.error(e);
    return { error: "명함을 전하지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }

  after(() =>
    pushToMentor(mentor.slug, {
      title: "새 명함이 도착했습니다",
      body: `${card.name}${card.org ? ` (${card.org})` : ""}${card.memo ? ` · ${card.memo.replace(/\s+/g, " ").slice(0, 60)}` : ""}`,
      url: `/mentoring/admin?mentor=${mentor.slug}&tab=contacts`,
      tag: `card-${card.email}`,
    }),
  );
  revalidatePath("/mentoring/admin");
  return { ok: true };
}
