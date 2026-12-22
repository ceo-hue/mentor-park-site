"use server";

import { optionalIssue } from "@/lib/legal";

import { findMentor } from "@/content/mentors";
import { accessKey, hasScheduleAccess } from "@/lib/mentoring/access";
import { joinModeOf } from "@/lib/mentoring/config";
import { str } from "@/lib/mentoring/form";
import { JOIN_CLOSED, JOIN_FULL, joinRoster } from "@/lib/mentoring/roster-join";
import { revalidateMentoring } from "@/lib/mentoring/site";
import { getStore } from "@/lib/mentoring/store";
import { sheetOf } from "./action-helpers";

/** 공개 참가 멘토링: 시트에서 직접 참가 등록 → 참가자 명단에 들어가고, 그 이름이 골라진 채로 신청을 이어 간다 */

export type JoinState = { error?: string; index?: number; added?: boolean };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^[\d+\-\s()]{8,}$/;

export async function selfJoinProject(_prev: JoinState, form: FormData): Promise<JoinState> {
  const store = getStore();
  if (!store) return { error: "신청 시스템을 준비하고 있습니다. 잠시 후 다시 시도해 주세요." };
  if (str(form, "website")) return { error: "등록을 처리하지 못했습니다." }; // 자동 입력 방지
  const mentor = findMentor(str(form, "mentor", 60));
  if (!mentor) return { error: "멘토를 다시 선택해 주세요." };
  const { project, hash } = await sheetOf(store, mentor.slug, str(form, "project", 40));
  if (!project || !hash || !(await hasScheduleAccess(accessKey(mentor.slug, project.id), hash))) return { error: "페이지를 다시 열고 비밀번호를 입력해 주세요." };
  if (project.status === "completed") return { error: "완료된 프로그램입니다." };
  if (joinModeOf(project) !== "open") return { error: JOIN_CLOSED };

  const optionalError = optionalIssue(form,"join");
  if (optionalError) return optionalError;
  const person = { name: str(form, "name", 40), email: str(form, "email", 120), phone: str(form, "phone", 30), company: str(form, "company", 120), item: str(form, "item", 120) };
  if (!person.name) return { error: "이름을 입력해 주세요." };
  if (!EMAIL.test(person.email)) return { error: "이메일 주소를 확인해 주세요." };
  if (!PHONE.test(person.phone)) return { error: "연락처를 확인해 주세요." };
  if (form.get("consent") !== "on") return { error: "개인정보 이용에 동의해 주세요." };
  // 같은 멘토링에 짧은 시간에 몰아서 등록하지 못하게 (명단 저장이 겹치지 않도록)
  if (!(await store.allowPmfLink(`join:${project.id}`, 3))) return { error: "방금 다른 분이 등록했습니다. 잠시 후 다시 눌러 주세요." };

  try {
    const r = await joinRoster(store, project.id, person);
    if (!r.ok) return { error: r.reason === "full" ? JOIN_FULL : r.reason === "closed" ? JOIN_CLOSED : "신청 페이지를 다시 열어 주세요." };
    revalidateMentoring();
    return { index: r.index, added: r.added };
  } catch (e) {
    console.error("[mentoring self join]", e);
    return { error: "등록하지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }
}
