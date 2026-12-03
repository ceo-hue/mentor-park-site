"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { findMentor, mentors } from "@/content/mentors";
import { canManageMentor } from "@/lib/mentoring/auth";
import { normalizeOffer, type Offer, type OfferData } from "@/lib/mentoring/offer";
import { offerDocument } from "@/lib/mentoring/offerDoc";
import { getStore } from "@/lib/mentoring/store";

type Result = { error?: string; offer?: Offer };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function context(mentorSlug: string) {
  const mentor = findMentor(mentorSlug);
  if (!mentor || !(await canManageMentor(mentor.slug))) return { error: "권한이 없습니다. 다시 로그인해 주세요." } as const;
  const store = getStore();
  if (!store) return { error: "저장소가 연결되지 않았습니다." } as const;
  return { mentor, store } as const;
}
const cleanProfiles = (v: unknown) => [...new Set((Array.isArray(v) ? v : []).map(String))].filter((s) => mentors.some((m) => m.slug === s)).slice(0, 6);

/** 제안서 저장 (id가 없으면 새로 만든다) */
export async function saveOffer(mentorSlug: string, input: { id?: string; title: string; data: OfferData; profiles: string[] }): Promise<Result> {
  const c = await context(mentorSlug);
  if ("error" in c) return { error: c.error };
  const title = String(input?.title ?? "").trim().slice(0, 120);
  if (!title) return { error: "목록에 보일 제안서 이름을 써 주세요." };
  try {
    const offer = await c.store.saveOffer({
      id: input.id && UUID.test(input.id) ? input.id : randomUUID(),
      mentor: c.mentor.slug,
      title,
      data: normalizeOffer(input.data),
      profiles: cleanProfiles(input.profiles),
    });
    revalidatePath("/mentoring/admin");
    return { offer };
  } catch (error) {
    console.error(error);
    return { error: "저장하지 못했습니다. 데이터베이스에 제안서 표(mentor_offers)가 있는지 확인해 주세요." };
  }
}

/** 복제: 같은 내용으로 새 제안서 (새 링크) */
export async function duplicateOffer(mentorSlug: string, id: string): Promise<Result> {
  const c = await context(mentorSlug);
  if ("error" in c) return { error: c.error };
  const from = (await c.store.listOffers(c.mentor.slug)).find((o) => o.id === id);
  if (!from) return { error: "제안서를 찾지 못했습니다." };
  try {
    const offer = await c.store.saveOffer({ id: randomUUID(), mentor: c.mentor.slug, title: `${from.title} (복사본)`.slice(0, 120), data: normalizeOffer(from.data), profiles: from.profiles });
    revalidatePath("/mentoring/admin");
    return { offer };
  } catch (error) {
    console.error(error);
    return { error: "복제하지 못했습니다." };
  }
}

/** 삭제: 이미 보낸 링크도 더 이상 열리지 않는다 */
export async function deleteOffer(mentorSlug: string, id: string): Promise<Result> {
  const c = await context(mentorSlug);
  if ("error" in c) return { error: c.error };
  if (!UUID.test(id)) return { error: "제안서를 찾지 못했습니다." };
  try {
    await c.store.deleteOffer(c.mentor.slug, id);
    revalidatePath("/mentoring/admin");
    return {};
  } catch (error) {
    console.error(error);
    return { error: "삭제하지 못했습니다." };
  }
}

/** 편집 중인 내용을 저장하지 않고 문서로 그려 본다 */
export async function previewOffer(mentorSlug: string, input: { title: string; data: OfferData; profiles: string[] }): Promise<{ html?: string; error?: string }> {
  const c = await context(mentorSlug);
  if ("error" in c) return { error: c.error };
  const now = new Date().toISOString();
  const profiles = cleanProfiles(input?.profiles).map((s) => mentors.find((m) => m.slug === s)!);
  const offer: Offer = { id: "preview", mentor: c.mentor.slug, title: String(input?.title ?? "").slice(0, 120), data: normalizeOffer(input?.data), profiles: profiles.map((m) => m.slug), token: "preview", created_at: now, updated_at: now };
  return { html: offerDocument(offer, c.mentor, profiles) };
}
