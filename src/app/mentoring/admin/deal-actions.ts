"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { findMentor } from "@/content/mentors";
import { canManageMentor } from "@/lib/mentoring/auth";
import { sameContact } from "@/lib/mentoring/contacts";
import { isDealStage, MAX_DEALS, type Deal, type DealStage } from "@/lib/mentoring/deals";
import { getStore } from "@/lib/mentoring/store";

export type DealResult = { error?: string; ok?: boolean };
const field = (form: FormData, name: string, max: number) => String(form.get(name) ?? "").trim().slice(0, max);
const EMAIL = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;
const TABLE_HINT = "저장하지 못했습니다. 데이터베이스에 영업 표가 있는지 확인해 주세요 (supabase/mentor_crm_sales.sql).";

async function context(form: FormData) {
  const mentor = findMentor(field(form, "mentor", 60));
  if (!mentor || !(await canManageMentor(mentor.slug))) return { error: "권한이 없습니다. 다시 로그인해 주세요." } as const;
  const store = getStore();
  if (!store) return { error: "저장소가 연결되지 않았습니다." } as const;
  return { mentor, store } as const;
}

/** 금액은 만원 단위로 받는다 (1,200 → 12,000,000원). 비우면 모름 */
function amountOf(raw: string): number | null | "bad" {
  const digits = raw.replace(/[,\s원만]/g, "");
  if (!digits) return null;
  if (!/^\d+(\.\d+)?$/.test(digits)) return "bad";
  const won = Math.round(Number(digits) * 10_000);
  return won > 100_000_000_000 ? "bad" : won;
}

/** 영업 카드 만들기·고치기. 새 담당자를 적으면 고객 목록에도 기관 담당자로 넣는다 */
export async function saveDeal(_prev: DealResult, form: FormData): Promise<DealResult> {
  const c = await context(form);
  if ("error" in c) return { error: c.error };
  const id = field(form, "id", 40);
  const title = field(form, "title", 120);
  const org = field(form, "org", 120);
  const stage = field(form, "stage", 20);
  const expected = field(form, "expected", 7);
  const amount = amountOf(field(form, "amount", 20));
  if (!title) return { error: "영업 이름을 적어 주세요. (예: 2027 관악S밸리 IR 컨설팅)" };
  if (!org) return { error: "기관명을 적어 주세요." };
  if (!isDealStage(stage)) return { error: "단계를 골라 주세요." };
  if (amount === "bad") return { error: "금액은 만원 단위 숫자로 적어 주세요. (예: 1200)" };
  if (expected && !/^\d{4}-\d{2}$/.test(expected)) return { error: "예상 시기를 확인해 주세요." };

  let contact = field(form, "contact", 120).toLowerCase();
  try {
    if (contact === "__new") {
      const email = field(form, "cemail", 120).toLowerCase();
      const person = field(form, "cperson", 60);
      if (!EMAIL.test(email)) return { error: "새 담당자 이메일을 확인해 주세요." };
      if (!person) return { error: "새 담당자 이름을 적어 주세요." };
      const existing = (await c.store.listContacts(c.mentor.slug)).find((s) => sameContact(s, email));
      if (!existing) {
        await c.store.saveContact({ id: randomUUID(), mentor: c.mentor.slug, kind: "org", email, org, person, title: field(form, "ctitle", 30), phone: field(form, "cphone", 30) });
      }
      contact = existing?.email.toLowerCase() ?? email;
    } else if (contact && !EMAIL.test(contact)) {
      contact = "";
    }

    const deals = await c.store.listDeals(c.mentor.slug);
    const before = id ? deals.find((d) => d.id === id) : undefined;
    if (id && !before) return { error: "영업 카드를 찾지 못했습니다. 새로고침해 주세요." };
    if (!before && deals.length >= MAX_DEALS) return { error: `영업 카드는 ${MAX_DEALS}개까지 둘 수 있습니다. 끝난 카드를 정리해 주세요.` };
    const now = new Date().toISOString();
    const history = before ? (before.stage === stage ? before.history : [...(before.history ?? []), { stage, at: now }]) : [{ stage, at: now }];
    const values: Omit<Deal, "id" | "mentor" | "created_at" | "updated_at"> = {
      title,
      org,
      contact,
      stage,
      amount,
      expected,
      offer: field(form, "offer", 60) || null,
      project: field(form, "project", 40) || null,
      note: String(form.get("note") ?? "").trim().slice(0, 2000),
      lost_reason: stage === "lost" ? field(form, "lost_reason", 200) : "",
      history: history.slice(-100),
    };
    await c.store.saveDeal({ id: before?.id ?? randomUUID(), mentor: c.mentor.slug, ...values });
  } catch (error) {
    console.error(error);
    return { error: TABLE_HINT };
  }
  revalidatePath("/mentoring/admin");
  return { ok: true };
}

/** 보드에서 단계만 옮긴다 */
export async function moveDeal(form: FormData): Promise<DealResult> {
  const c = await context(form);
  if ("error" in c) return { error: c.error };
  const id = field(form, "id", 40);
  const stage = field(form, "stage", 20);
  if (!isDealStage(stage)) return { error: "단계를 골라 주세요." };
  try {
    const deal = (await c.store.listDeals(c.mentor.slug)).find((d) => d.id === id);
    if (!deal) return { error: "영업 카드를 찾지 못했습니다. 새로고침해 주세요." };
    if (deal.stage === stage) return { ok: true };
    const at = new Date().toISOString();
    await c.store.saveDeal({
      id,
      mentor: c.mentor.slug,
      stage: stage as DealStage,
      history: [...(deal.history ?? []), { stage: stage as DealStage, at }].slice(-100),
      ...(stage === "lost" ? {} : { lost_reason: "" }),
    });
  } catch (error) {
    console.error(error);
    return { error: TABLE_HINT };
  }
  revalidatePath("/mentoring/admin");
  return { ok: true };
}

/** 영업 카드 지우기 (담당자 고객 정보는 그대로) */
export async function deleteDeal(form: FormData): Promise<DealResult> {
  const c = await context(form);
  if ("error" in c) return { error: c.error };
  try {
    await c.store.deleteDeal(c.mentor.slug, field(form, "id", 40));
  } catch (error) {
    console.error(error);
    return { error: TABLE_HINT };
  }
  revalidatePath("/mentoring/admin");
  return { ok: true };
}
