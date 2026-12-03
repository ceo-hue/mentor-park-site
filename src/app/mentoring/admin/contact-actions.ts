"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { findMentor } from "@/content/mentors";
import { canManageMentor } from "@/lib/mentoring/auth";
import type { ContactKind, ContactLog } from "@/lib/mentoring/contacts";
import { getStore } from "@/lib/mentoring/store";

type Result = { error?: string; ok?: boolean };
const KINDS: ContactKind[] = ["org", "company"];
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
  if (!KINDS.includes(kind)) return { error: "구분(기관·기업)을 골라 주세요." } as const;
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
