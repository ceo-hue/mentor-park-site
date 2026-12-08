"use server";

import { findMentor } from "@/content/mentors";
import { canManageMentor } from "@/lib/mentoring/auth";
import { pushEnabled, pushTo } from "@/lib/mentoring/push";
import { getStore, missingTable } from "@/lib/mentoring/store";

/** 설정 → 앱·알림: 이 기기에서 알림 켜기·끄기·시험 알림 */

export type PushResult = { ok?: boolean; error?: string };
export type DeviceSubscription = { endpoint: string; p256dh: string; auth: string; device: string };

const TABLE_HINT = "알림 기기를 저장하지 못했습니다. 데이터베이스에 알림 표가 있는지 확인해 주세요 (supabase/mentor_push_subscriptions.sql).";

async function context(mentorSlug: string) {
  const mentor = findMentor(mentorSlug);
  if (!mentor || !(await canManageMentor(mentor.slug))) return { error: "권한이 없습니다. 다시 로그인해 주세요." } as const;
  const store = getStore();
  if (!store) return { error: "저장소가 연결되지 않았습니다." } as const;
  if (!pushEnabled()) return { error: "알림 열쇠(VAPID)가 아직 등록되지 않았습니다." } as const;
  return { mentor, store } as const;
}

const clean = (sub: DeviceSubscription) => {
  let url: URL;
  try {
    url = new URL(sub.endpoint);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || sub.endpoint.length > 1000 || !sub.p256dh || sub.p256dh.length > 200 || !sub.auth || sub.auth.length > 100) return null;
  return { endpoint: sub.endpoint, p256dh: sub.p256dh, auth: sub.auth, device: String(sub.device ?? "").slice(0, 80) };
};

/** 이 기기에서 알림 켜기 (켠 뒤 바로 시험 알림을 하나 보낸다) */
export async function subscribePush(mentorSlug: string, sub: DeviceSubscription): Promise<PushResult> {
  const c = await context(mentorSlug);
  if ("error" in c) return { error: c.error };
  const row = clean(sub);
  if (!row) return { error: "이 기기의 알림 정보를 읽지 못했습니다. 다시 눌러 주세요." };
  try {
    await c.store.savePushSubscription({ mentor: c.mentor.slug, ...row });
  } catch (e) {
    console.error(e);
    return { error: missingTable(e) ? TABLE_HINT : "알림을 켜지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }
  await pushTo(row, { title: "알림이 켜졌습니다", body: `${c.mentor.name} 멘토에게 새 신청·문의가 오면 이 기기로 알려 드립니다.`, url: `/mentoring/admin?mentor=${c.mentor.slug}&tab=settings&sub=app`, tag: "push-on" });
  return { ok: true };
}

/** 이 기기 알림 끄기 */
export async function unsubscribePush(mentorSlug: string, endpoint: string): Promise<PushResult> {
  const c = await context(mentorSlug);
  if ("error" in c) return { error: c.error };
  try {
    await c.store.deletePushSubscription(c.mentor.slug, endpoint.slice(0, 1000));
  } catch (e) {
    console.error(e);
    return { error: missingTable(e) ? TABLE_HINT : "알림을 끄지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }
  return { ok: true };
}

/** 이 기기로 시험 알림 */
export async function testPush(mentorSlug: string, endpoint: string): Promise<PushResult> {
  const c = await context(mentorSlug);
  if ("error" in c) return { error: c.error };
  const subs = await c.store.listPushSubscriptions(c.mentor.slug).catch(() => []);
  const sub = subs.find((x) => x.endpoint === endpoint);
  if (!sub) return { error: "이 기기는 아직 알림이 켜져 있지 않습니다. '알림 켜기'를 눌러 주세요." };
  const sent = await pushTo(sub, { title: "시험 알림", body: "알림이 잘 옵니다. 새 신청·문의가 오면 이렇게 알려 드립니다.", url: `/mentoring/admin?mentor=${c.mentor.slug}&tab=settings&sub=app`, tag: "push-test" });
  if (sent === "gone") {
    await c.store.deletePushSubscription(c.mentor.slug, endpoint);
    return { error: "이 기기의 알림이 꺼져 있습니다. '알림 켜기'를 다시 눌러 주세요." };
  }
  return sent === "sent" ? { ok: true } : { error: "알림을 보내지 못했습니다. 잠시 후 다시 시도해 주세요." };
}

/** 이 기기가 지금 알림을 받는지 (화면을 열 때 확인) */
export async function pushStatus(mentorSlug: string, endpoint: string): Promise<{ on: boolean; devices: number }> {
  const mentor = findMentor(mentorSlug);
  const store = getStore();
  if (!mentor || !store || !(await canManageMentor(mentor.slug))) return { on: false, devices: 0 };
  const subs = await store.listPushSubscriptions(mentor.slug).catch(() => []);
  return { on: Boolean(endpoint) && subs.some((x) => x.endpoint === endpoint), devices: subs.length };
}
