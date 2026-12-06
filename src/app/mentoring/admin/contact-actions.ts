"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { findMentor } from "@/content/mentors";
import { canManageMentor } from "@/lib/mentoring/auth";
import type { ContactKind, ContactLog } from "@/lib/mentoring/contacts";
import { getStore } from "@/lib/mentoring/store";

type Result = { error?: string; ok?: boolean };
const KINDS: ContactKind[] = ["org", "company", "pre"];
const MAX_LOGS = 300;
const field = (form: FormData, name: string, max: number) => String(form.get(name) ?? "").trim().slice(0, max);
const EMAIL = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;

async function context(form: FormData) {
  const mentor = findMentor(field(form, "mentor", 60));
  if (!mentor || !(await canManageMentor(mentor.slug))) return { error: "권한이 없습니다. 다시 로그인해 주세요." } as const;
  const store = getStore();
  if (!store) return { error: "저장소가 연결되지 않았습니다." } as const;
  const kind = field(form, "kind", 10) as ContactKind;
  const email = field(form, "email", 120).toLowerCase();
  if (!KINDS.includes(kind)) return { error: "구분(예비창업·기업·기관)을 골라 주세요." } as const;
  if (!EMAIL.test(email)) return { error: "이메일 주소를 확인해 주세요." } as const;
  const existing = (await store.listContacts(mentor.slug)).find((c) => c.email.toLowerCase() === email) ?? null;
  return { mentor, store, kind, email, existing } as const;
}

/** 기본 정보 (이름·연락처는 처음 등록할 때 자동 값을 그대로 담아 둔다) */
const profile = (form: FormData) => ({
  org: field(form, "org", 120),
  person: field(form, "person", 60),
  title: field(form, "title", 30),
  phone: field(form, "phone", 30),
  item: field(form, "item", 120),
});

/** 고객 정보 저장: 기관·이름·연락처·태그·만난 곳·주요 특징 (기록은 그대로) */
export async function saveContact(_prev: Result, form: FormData): Promise<Result> {
  const c = await context(form);
  if ("error" in c) return { error: c.error };
  const info = profile(form);
  // 예비창업자가 '회사명 없음'을 고르면 회사명을 비워 두고 '예비창업'으로 보여 준다
  if (c.kind === "pre" && form.get("noOrg") === "on") info.org = "";
  if (!info.org && !info.person) return { error: "기관·회사명이나 이름 중 하나는 입력해 주세요." };
  const tags = [...new Set(field(form, "tags", 300).split(/[,，#]/).map((t) => t.trim().slice(0, 20)).filter(Boolean))].slice(0, 10);
  try {
    await c.store.saveContact({
      id: c.existing?.id ?? randomUUID(),
      mentor: c.mentor.slug,
      kind: c.kind,
      email: c.email,
      ...info,
      tags,
      met: field(form, "met", 200),
      traits: String(form.get("traits") ?? "").trim().slice(0, 2000),
      relation: field(form, "relation", 100),
      address: field(form, "address", 200),
      expertise: field(form, "expertise", 300),
      extension: field(form, "extension", 20),
      unsubscribed_at: form.get("unsubscribed") === "on" ? (c.existing?.unsubscribed_at ?? new Date().toISOString()) : null,
    });
  } catch (error) {
    console.error(error);
    return { error: "저장하지 못했습니다. 데이터베이스에 고객 표가 있는지 확인해 주세요." };
  }
  revalidatePath("/mentoring/admin");
  return { ok: true };
}

/** 기록 남기기: 날짜와 내용 (미팅, 통화, 소개, 성과 등) */
export async function addContactLog(_prev: Result, form: FormData): Promise<Result> {
  const c = await context(form);
  if ("error" in c) return { error: c.error };
  const text = String(form.get("text") ?? "").trim().slice(0, 1000);
  const day = field(form, "at", 10);
  if (!text) return { error: "기록할 내용을 적어 주세요." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return { error: "날짜를 확인해 주세요." };
  const logs: ContactLog[] = [...(c.existing?.logs ?? []), { id: randomUUID(), at: day, text }].slice(-MAX_LOGS);
  try {
    await c.store.saveContact({
      id: c.existing?.id ?? randomUUID(),
      mentor: c.mentor.slug,
      kind: c.kind,
      email: c.email,
      ...(c.existing ? {} : profile(form)),
      logs,
    });
  } catch (error) {
    console.error(error);
    return { error: "기록을 저장하지 못했습니다. 데이터베이스에 고객 표가 있는지 확인해 주세요." };
  }
  revalidatePath("/mentoring/admin");
  return { ok: true };
}

/** 남긴 기록 하나 지우기 */
export async function deleteContactLog(form: FormData) {
  const c = await context(form);
  if ("error" in c || !c.existing) return;
  const id = field(form, "log", 40);
  await c.store.saveContact({ id: c.existing.id, mentor: c.mentor.slug, kind: c.existing.kind, email: c.email, logs: (c.existing.logs ?? []).filter((l) => l.id !== id) });
  revalidatePath("/mentoring/admin");
}

/** 직접 적은 정보를 모두 지운다 (자동으로 모인 사람은 목록에 남고, 만난 곳·특징·기록·태그만 사라진다) */
export async function deleteContact(form: FormData) {
  const mentor = findMentor(field(form, "mentor", 60));
  const id = field(form, "id", 40);
  if (!mentor || !id || !(await canManageMentor(mentor.slug))) return;
  await getStore()?.deleteContact(mentor.slug, id);
  revalidatePath("/mentoring/admin");
}

/** 다음 연락: 날짜와 할 일. 날짜를 비우면 지운다 (날짜가 되면 일정 탭 '처리할 일'에 뜬다) */
export async function saveFollowUp(_prev: Result, form: FormData): Promise<Result> {
  const c = await context(form);
  if ("error" in c) return { error: c.error };
  const day = field(form, "next_at", 10);
  const text = field(form, "next_text", 200);
  if (day && !/^\d{4}-\d{2}-\d{2}$/.test(day)) return { error: "날짜를 확인해 주세요." };
  if (!day && text) return { error: "언제 연락할지 날짜를 골라 주세요." };
  try {
    await c.store.saveContact({
      id: c.existing?.id ?? randomUUID(),
      mentor: c.mentor.slug,
      kind: c.kind,
      email: c.email,
      ...(c.existing ? {} : profile(form)),
      next_at: day || null,
      next_text: day ? text : "",
    });
  } catch (error) {
    console.error(error);
    return { error: "저장하지 못했습니다. 데이터베이스에 다음 연락 칸이 있는지 확인해 주세요 (supabase/mentor_crm_sales.sql)." };
  }
  revalidatePath("/mentoring/admin");
  return { ok: true };
}

/** 연락 완료: 할 일을 오늘 날짜 기록으로 남기고 다음 연락을 비운다 */
export async function doneFollowUp(_prev: Result, form: FormData): Promise<Result> {
  const c = await context(form);
  if ("error" in c) return { error: c.error };
  if (!c.existing?.next_at) return { ok: true };
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
  const memo = field(form, "memo", 500);
  const what = c.existing.next_text || "연락";
  const text = `연락 완료: ${what}${memo ? ` — ${memo}` : ""}`;
  try {
    await c.store.saveContact({
      id: c.existing.id,
      mentor: c.mentor.slug,
      kind: c.existing.kind,
      email: c.email,
      next_at: null,
      next_text: "",
      logs: [...(c.existing.logs ?? []), { id: randomUUID(), at: today, text }].slice(-MAX_LOGS),
    });
  } catch (error) {
    console.error(error);
    return { error: "저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요." };
  }
  revalidatePath("/mentoring/admin");
  return { ok: true };
}
