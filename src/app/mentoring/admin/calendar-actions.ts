"use server";

import { findMentor } from "@/content/mentors";
import { canManageMentor } from "@/lib/mentoring/auth";
import { calendarPath, newCalendarKey } from "@/lib/mentoring/calendar";
import { siteUrl } from "@/lib/mentoring/site";
import { getStore, missingTable } from "@/lib/mentoring/store";

/** 설정 → 캘린더 연동: 구독 주소 켜기·새로 만들기·끄기 */

export type CalendarResult = { url?: string; error?: string };

const TABLE_HINT = "캘린더 연동 정보를 저장하지 못했습니다. 데이터베이스에 캘린더 표가 있는지 확인해 주세요 (supabase/mentor_calendar_feeds.sql).";

async function context(mentorSlug: string) {
  const mentor = findMentor(mentorSlug);
  if (!mentor || !(await canManageMentor(mentor.slug))) return { error: "권한이 없습니다. 다시 로그인해 주세요." } as const;
  const store = getStore();
  if (!store) return { error: "저장소가 연결되지 않았습니다." } as const;
  return { mentor, store } as const;
}

/** 지금 쓰는 구독 주소 (꺼져 있으면 빈 문자열) */
export async function calendarUrl(mentorSlug: string): Promise<string> {
  const c = await context(mentorSlug);
  if ("error" in c) return "";
  const key = await c.store.getCalendarKey(c.mentor.slug).catch(() => null);
  return key ? `${await siteUrl()}${calendarPath(c.mentor.slug, key)}` : "";
}

/** 켜기 (이미 켜져 있으면 그 주소) · renew면 새 주소를 만들어 예전 주소를 막는다 */
export async function turnOnCalendar(mentorSlug: string, renew = false): Promise<CalendarResult> {
  const c = await context(mentorSlug);
  if ("error" in c) return { error: c.error };
  try {
    let key = renew ? null : await c.store.getCalendarKey(c.mentor.slug);
    if (!key) {
      key = newCalendarKey();
      await c.store.setCalendarKey(c.mentor.slug, key);
    }
    return { url: `${await siteUrl()}${calendarPath(c.mentor.slug, key)}` };
  } catch (e) {
    console.error(e);
    return { error: missingTable(e) ? TABLE_HINT : "캘린더 연동을 켜지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }
}

/** 끄기: 구독 주소가 더 열리지 않는다 (캘린더 앱에 남은 일정은 다음 새로고침 때 사라지거나 그대로 멈춘다) */
export async function turnOffCalendar(mentorSlug: string): Promise<CalendarResult> {
  const c = await context(mentorSlug);
  if ("error" in c) return { error: c.error };
  try {
    await c.store.setCalendarKey(c.mentor.slug, null);
    return {};
  } catch (e) {
    console.error(e);
    return { error: missingTable(e) ? TABLE_HINT : "캘린더 연동을 끄지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }
}
