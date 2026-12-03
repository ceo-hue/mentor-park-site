"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { findMentor } from "@/content/mentors";
import { canManageMentor } from "@/lib/mentoring/auth";
import type { ContactKind, ContactStatus } from "@/lib/mentoring/contacts";
import { getStore } from "@/lib/mentoring/store";

type Result = { error?: string; ok?: boolean };
const KINDS: ContactKind[] = ["org", "company"];
const STATUSES: ContactStatus[] = ["lead", "active", "done"];
const field = (form: FormData, name: string, max: number) => String(form.get(name) ?? "").trim().slice(0, max);

/** 고객 저장: 자동으로 모인 사람이면 메모·태그·상태 등을 덧붙이고, 없던 사람이면 새로 등록한다 (이메일 기준) */
export async function saveContact(_prev: Result, form: FormData): Promise<Result> {
  const mentor = findMentor(field(form, "mentor", 60));
  if (!mentor || !(await canManageMentor(mentor.slug))) return { error: "권한이 없습니다. 다시 로그인해 주세요." };
  const store = getStore();
  if (!store) return { error: "저장소가 연결되지 않았습니다." };
  const kind = field(form, "kind", 10) as ContactKind;
  const status = field(form, "status", 10) as ContactStatus;
  const email = field(form, "email", 120);
  if (!KINDS.includes(kind)) return { error: "구분(기관·기업)을 골라 주세요." };
  if (!STATUSES.includes(status)) return { error: "상태를 골라 주세요." };
  if (!/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(email)) return { error: "이메일 주소를 확인해 주세요." };
  const org = field(form, "org", 120);
  const person = field(form, "person", 60);
  if (!org && !person) return { error: "기관·회사명이나 이름 중 하나는 입력해 주세요." };
  const tags = [...new Set(field(form, "tags", 300).split(/[,，#]/).map((t) => t.trim().slice(0, 20)).filter(Boolean))].slice(0, 10);
  const note = String(form.get("note") ?? "").trim().slice(0, 2000);
  try {
    await store.saveContact({
      id: field(form, "id", 40) || randomUUID(),
      mentor: mentor.slug,
      kind,
      email: email.toLowerCase(),
      org,
      person,
      title: field(form, "title", 30),
      phone: field(form, "phone", 30),
      item: field(form, "item", 120),
      tags,
      note,
      status,
    });
  } catch (error) {
    console.error(error);
    return { error: "저장하지 못했습니다. 데이터베이스에 고객 표가 있는지 확인해 주세요." };
  }
  revalidatePath("/mentoring/admin");
  return { ok: true };
}

/** 직접 적은 정보를 지운다 (자동으로 모인 사람은 목록에 그대로 남고, 메모·태그만 사라진다) */
export async function deleteContact(form: FormData) {
  const mentor = findMentor(field(form, "mentor", 60));
  const id = field(form, "id", 40);
  if (!mentor || !id || !(await canManageMentor(mentor.slug))) return;
  await getStore()?.deleteContact(mentor.slug, id);
  revalidatePath("/mentoring/admin");
}
