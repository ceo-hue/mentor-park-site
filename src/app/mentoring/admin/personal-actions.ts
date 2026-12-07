"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { findMentor } from "@/content/mentors";
import { canManageMentor } from "@/lib/mentoring/auth";
import { DATE, MAX_PERSONAL_EVENTS, PERSONAL_KINDS, TIME, isPersonalKind } from "@/lib/mentoring/personal";
import { getStore } from "@/lib/mentoring/store";

export type PersonalResult = { error?: string; ok?: boolean; id?: string };
const field = (form: FormData, name: string, max: number) => String(form.get(name) ?? "").trim().slice(0, max);
const TABLE_HINT = "저장하지 못했습니다. 데이터베이스에 개인 일정 표가 있는지 확인해 주세요 (supabase/mentor_personal_events.sql).";

async function context(form: FormData) {
  const mentor = findMentor(field(form, "mentor", 60));
  if (!mentor || !(await canManageMentor(mentor.slug))) return { error: "권한이 없습니다. 다시 로그인해 주세요." } as const;
  const store = getStore();
  if (!store) return { error: "저장소가 연결되지 않았습니다." } as const;
  return { mentor, store } as const;
}

/** 개인 일정 넣기·고치기 */
export async function savePersonalEvent(_prev: PersonalResult, form: FormData): Promise<PersonalResult> {
  const c = await context(form);
  if ("error" in c) return { error: c.error };
  const id = field(form, "id", 40);
  const date = field(form, "date", 10);
  const title = field(form, "title", 80);
  // 구분은 여러 개 고를 수 있다 (예: 강의 + 멘토링). 화면 순서대로 저장
  const picked = form.getAll("kinds").map(String);
  const kinds = PERSONAL_KINDS.map((k) => k.kind).filter((k) => picked.includes(k));
  const allDay = form.get("all_day") === "on";
  const start = allDay ? "" : field(form, "start_time", 5);
  const end = allDay ? "" : field(form, "end_time", 5);
  if (!DATE.test(date)) return { error: "날짜를 확인해 주세요." };
  if (!title) return { error: "일정 이름을 적어 주세요. (예: ○○대학교 창업 특강)" };
  if (!kinds.length || !picked.every(isPersonalKind)) return { error: "구분을 하나 이상 골라 주세요." };
  if (!allDay && !TIME.test(start)) return { error: "시작 시간을 골라 주세요. 시간이 없으면 '하루 종일'을 켜세요." };
  if (end && !TIME.test(end)) return { error: "끝나는 시간을 확인해 주세요." };
  if (end && end <= start) return { error: "끝나는 시간은 시작 시간보다 늦어야 합니다." };
  const saveId = id || randomUUID();
  try {
    const events = await c.store.listPersonalEvents(c.mentor.slug);
    if (id && !events.some((e) => e.id === id)) return { error: "일정을 찾지 못했습니다. 새로고침해 주세요." };
    if (!id && events.length >= MAX_PERSONAL_EVENTS) return { error: `개인 일정은 ${MAX_PERSONAL_EVENTS}개까지 둘 수 있습니다. 지난 일정을 정리해 주세요.` };
    await c.store.savePersonalEvent({
      id: saveId,
      mentor: c.mentor.slug,
      date,
      start_time: start,
      end_time: end,
      kind: kinds[0],
      kinds,
      title,
      place: field(form, "place", 120),
      memo: String(form.get("memo") ?? "").trim().slice(0, 500),
    });
  } catch (error) {
    console.error(error);
    return { error: TABLE_HINT };
  }
  revalidatePath("/mentoring/admin");
  return { ok: true, id: saveId };
}

/** 개인 일정 지우기 */
export async function deletePersonalEvent(form: FormData): Promise<PersonalResult> {
  const c = await context(form);
  if ("error" in c) return { error: c.error };
  try {
    await c.store.deletePersonalEvent(c.mentor.slug, field(form, "id", 40));
  } catch (error) {
    console.error(error);
    return { error: TABLE_HINT };
  }
  revalidatePath("/mentoring/admin");
  return { ok: true };
}
