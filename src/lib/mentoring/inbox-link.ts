import { findMentor } from "@/content/mentors";
import { mentorLoginEmail, mentorMailLinkPath } from "./auth";
import { siteUrl } from "./site";
import { mentorsReady } from "./store";

/** 알림 메일의 '문의함에서 보기' 버튼은 3일 동안 비밀번호 없이 들어오는 로그인 링크로 만든다 */
const ALERT_LINK_SECONDS = 3 * 24 * 60 * 60;

/**
 * 멘토에게 보내는 새 요청 알림의 문의함 주소.
 * 알림이 그 멘토 본인 이메일로 갈 때만 로그인 링크를 넣고, 아니면(운영자 메일함으로 가는 경우) 보통 주소를 쓴다
 */
export async function mentorInboxUrl(slug: string) {
  await mentorsReady();
  const next = `/mentoring/admin?tab=inquiries&mentor=${encodeURIComponent(slug)}`;
  const mentor = findMentor(slug);
  const loginEmail = mentor ? mentorLoginEmail(mentor) : null;
  const path = mentor && loginEmail && loginEmail === mentor.email.trim().toLowerCase() ? mentorMailLinkPath(mentor, ALERT_LINK_SECONDS, next) : null;
  return `${await siteUrl()}${path ?? next}`;
}
