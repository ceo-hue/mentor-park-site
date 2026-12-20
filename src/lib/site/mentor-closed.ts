import { canManageMentor } from "@/lib/mentoring/auth";
import { mentorHidden } from "./overrides";
import { siteSettings } from "./settings";

/** 사이트 관리에서 숨긴 멘토 (서버 전용): 멘토 페이지를 닫고 새 신청 · 예약 · 행사 요청을 받지 않는다 */
export async function mentorClosed(slug: string) {
  return mentorHidden(slug, await siteSettings());
}

/** 숨긴 멘토의 페이지는 그 멘토와 관리자만 본다 (다른 사람에게는 없는 페이지) */
export async function mentorPageClosed(slug: string) {
  return (await mentorClosed(slug)) && !(await canManageMentor(slug));
}

export const MENTOR_CLOSED = "지금은 신청을 받지 않는 멘토입니다.";
