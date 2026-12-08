import webpush from "web-push";
import { getStore, ifMissing } from "./store";
import type { PushSubscriptionRow } from "./stores/shared";

/**
 * 스마트폰 알림 (Web Push).
 * 멘토가 관리 앱에서 '알림 켜기'를 누른 기기들로 새 신청·문의를 알린다.
 * VAPID_PUBLIC_KEY·VAPID_PRIVATE_KEY 환경 변수가 있어야 켜진다.
 */

export type PushMessage = {
  title: string;
  body: string;
  /** 알림을 누르면 열 주소 (관리 화면 안) */
  url: string;
  /** 같은 tag의 알림은 새 것으로 바뀐다 */
  tag?: string;
};

export const pushEnabled = () => Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
export const pushPublicKey = () => process.env.VAPID_PUBLIC_KEY ?? "";

function setup() {
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:ceo@onairplanet.com", process.env.VAPID_PUBLIC_KEY ?? "", process.env.VAPID_PRIVATE_KEY ?? "");
}

/** 한 기기로 보낸다. 그 기기가 알림을 끈(없어진) 구독이면 "gone" */
export async function pushTo(sub: Pick<PushSubscriptionRow, "endpoint" | "p256dh" | "auth">, message: PushMessage): Promise<"sent" | "gone" | "failed"> {
  if (!pushEnabled()) return "failed";
  setup();
  try {
    await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify(message), { TTL: 60 * 60 * 24, urgency: "high" });
    return "sent";
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) return "gone";
    console.error("[mentoring push]", status, e instanceof Error ? e.message : e);
    return "failed";
  }
}

/** 멘토의 모든 기기로 보낸다. 실패해도 신청·문의 처리를 막지 않는다 (오류는 기록만) */
export async function pushToMentor(mentor: string, message: PushMessage) {
  if (!pushEnabled()) return;
  const store = getStore();
  if (!store) return;
  try {
    const subs = await store.listPushSubscriptions(mentor).catch(ifMissing([]));
    await Promise.all(
      subs.map(async (sub) => {
        if ((await pushTo(sub, message)) === "gone") await store.deletePushSubscription(mentor, sub.endpoint);
      })
    );
  } catch (e) {
    console.error("[mentoring push]", e);
  }
}
