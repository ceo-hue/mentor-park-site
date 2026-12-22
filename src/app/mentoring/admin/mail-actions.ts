"use server";

import { siteUrl } from "@/lib/mentoring/site";
import { str as field } from "@/lib/mentoring/form";
import { revalidatePath } from "next/cache";
import { findMentor } from "@/content/mentors";
import { canManageMentor } from "@/lib/mentoring/auth";
import { addDate, isPromo, kstAt, NIGHT_PROMO_ERROR, nightKST, parseSendAt, whenLabel } from "@/lib/mentoring/mailQueue";
import { deliverNow, makeReminders, previewJob } from "@/lib/mentoring/mailWorker";
import { getStore } from "@/lib/mentoring/store";
import { deliverText, mobileNumber } from "@/lib/mentoring/sms";

export type MailQueueResult = { error?: string; ok?: boolean; message?: string };
const DENIED = { error: "권한이 없습니다. 다시 로그인해 주세요." };
const TRY_AGAIN = { error: "처리하지 못했습니다. 잠시 후 다시 해 주세요." };
/** 저장소 오류는 "이미 보냄" 같은 엉뚱한 안내 대신 다시 해 달라고 알리고 기록을 남긴다 */
async function safely<T extends object>(work: () => Promise<T>): Promise<T | typeof TRY_AGAIN> {
  try {
    return await work();
  } catch (e) {
    console.error("[mentoring mail queue action]", e);
    return TRY_AGAIN;
  }
}
const str = (f: FormData, k: string) => field(f, k, 80);


/** 이 멘토를 관리할 수 있으면 저장소와 멘토 slug */
async function managed(form: FormData) {
  const mentor = findMentor(str(form, "mentor"));
  if (!mentor || !(await canManageMentor(mentor.slug))) return null;
  const store = getStore();
  return store ? { store, mentor: mentor.slug } : null;
}

/** 보낼 예정인 메일 취소 */
export async function cancelQueuedMail(_prev: MailQueueResult, form: FormData): Promise<MailQueueResult> {
  const c = await managed(form);
  if (!c) return DENIED;
  return safely(async () => {
    const row = await c.store.updateQueuedMail(str(form, "id"), { status: "cancelled", error: "직접 취소했습니다." }, { mentor: c.mentor, from: "scheduled" });
    if (!row) return { error: "이미 보냈거나 취소된 메일입니다. 새로고침해 주세요." };
    revalidatePath("/mentoring/admin");
    return { ok: true, message: "취소했습니다." };
  });
}

/** 지금 바로 보내기 */
export async function sendQueuedNow(_prev: MailQueueResult, form: FormData): Promise<MailQueueResult> {
  const c = await managed(form);
  if (!c) return DENIED;
  return safely(async () => {
    const q = await c.store.getQueuedMail(str(form, "id"), c.mentor);
    if (q && isPromo(q) && nightKST(new Date().toISOString())) return { error: NIGHT_PROMO_ERROR };
    const r = await deliverNow(str(form, "id"), c.mentor, await siteUrl());
    revalidatePath("/mentoring/admin");
    if (r === "sent") return { ok: true, message: "보냈습니다." };
    if (r === "cancelled") return { error: "보내지 않았습니다. 목록에서 이유를 확인해 주세요." };
    if (r === "skip") return { error: "이미 보냈거나 취소된 메일입니다. 새로고침해 주세요." };
    return { error: "보내지 못했습니다. 잠시 뒤 다시 보냅니다." };
  });
}

/** 보낼 시각 바꾸기. 못 보냈거나 취소한 메일도 다시 예약할 수 있다 */
export async function rescheduleQueuedMail(_prev: MailQueueResult, form: FormData): Promise<MailQueueResult> {
  const c = await managed(form);
  if (!c) return DENIED;
  const when = parseSendAt(form.get("send_at"));
  if (when.error || !when.at) return { error: when.error ?? "보낼 날짜와 시각을 골라 주세요." };
  const at = when.at;
  const id = str(form, "id");
  return safely(async () => {
    const current = await c.store.getQueuedMail(id, c.mentor);
    if (!current || current.status === "sent" || current.status === "sending") return { error: "이미 보낸 메일은 바꿀 수 없습니다. 새로고침해 주세요." };
    if (isPromo(current) && nightKST(at)) return { error: NIGHT_PROMO_ERROR };
    const row = await c.store.updateQueuedMail(id, { status: "scheduled", send_at: at, tries: 0, error: "" }, { mentor: c.mentor, from: current.status });
    if (!row) return { error: "바꾸지 못했습니다. 새로고침한 뒤 다시 해 주세요." };
    revalidatePath("/mentoring/admin");
    return { ok: true, message: `${whenLabel(at)}에 보냅니다.` };
  });
}

/** 미리보기: 예약할 때 만든 본문. 보낼 때 만드는 메일은 안내만 */
export async function previewQueuedMail(mentor: string, id: string): Promise<{ html?: string; note?: string; error?: string }> {
  const m = findMentor(mentor);
  if (!m || !(await canManageMentor(m.slug))) return DENIED;
  let q;
  try {
    q = await getStore()?.getQueuedMail(id, m.slug);
  } catch (e) {
    console.error("[mentoring mail queue preview]", e);
    return TRY_AGAIN;
  }
  if (!q) return { error: "메일을 찾지 못했습니다." };
  // 전날 알림은 보낼 때 만드는 메일이라, 지금 일정으로 만들어 보여 준다
  if (q.job) {
    const store = getStore();
    if (!store) return TRY_AGAIN;
    try {
      return await previewJob(store, q, await siteUrl());
    } catch (e) {
      console.error("[mentoring mail queue preview]", e);
      return TRY_AGAIN;
    }
  }
  // 첨부 이미지(QR)는 미리보기에서 바로 보이게
  let html = q.html;
  for (const a of q.attachments) if (a.cid) html = html.replaceAll(`cid:${a.cid}`, `data:image/png;base64,${a.content}`);
  return { html };
}

/** 멘토링 전날 알림 켜기·끄기와 보낼 시각. 시각을 바꾸면 보낼 예정인 알림도 옮긴다 */
export async function saveReminderSettings(_prev: MailQueueResult, form: FormData): Promise<MailQueueResult> {
  const c = await managed(form);
  if (!c) return DENIED;
  const reminder = form.get("reminder") === "on";
  // 문자 스위치가 화면에 없었으면(문자 미연결) 저장된 값을 그대로 둔다
  const sms = form.has("smsShown") ? form.get("sms") === "on" : await c.store.getMailSettings(c.mentor).then((x) => x.sms, () => true);
  const hour = Math.round(Number(form.get("hour")));
  if (!Number.isFinite(hour) || hour < 6 || hour > 22) return { error: "보낼 시각을 다시 골라 주세요." };
  try {
    await c.store.saveMailSettings(c.mentor, { reminder, reminder_hour: hour, sms });
  } catch (e) {
    console.error(e);
    return { error: "저장하지 못했습니다. 예약 메일 표(SQL)를 먼저 만들어야 합니다." };
  }
  const now = Date.now();
  const rows = await c.store.listMailQueue(c.mentor).catch((e) => {
    console.error("[mentoring reminder settings]", e);
    return [];
  });
  for (const r of rows) {
    if (r.source !== "reminder" || r.status !== "scheduled" || !r.job || r.job.t === "report" || r.job.t === "project-notice") continue;
    const at = kstAt(addDate(r.job.date, -1), hour);
    if (Date.parse(at) > now && at !== r.send_at) await c.store.updateQueuedMail(r.id, { send_at: at }, { mentor: c.mentor, from: "scheduled" }).catch((e) => console.error("[mentoring reminder settings]", e));
  }
  if (reminder) await makeReminders(c.store, c.mentor).catch((e) => console.error(e));
  revalidatePath("/mentoring/admin");
  const texts = form.has("smsShown") ? (sms ? " 문자로도 보냅니다." : " 문자는 보내지 않습니다.") : "";
  return { ok: true, message: (reminder ? `멘토링 전날 ${hour}시에 알림을 보냅니다.` : "전날 알림을 껐습니다.") + texts };
}

/** 문자 연결 확인: 관리자가 적은 번호로 테스트 문자 한 통 */
export async function sendTestText(mentorSlug: string, phone: string): Promise<MailQueueResult> {
  const mentor = findMentor(String(mentorSlug).slice(0, 80));
  if (!mentor || !(await canManageMentor(mentor.slug))) return DENIED;
  if (!mobileNumber(phone)) return { error: "휴대폰 번호를 다시 확인해 주세요. (예: 010-1234-5678)" };
  const sent = await deliverText(phone, "[온에어플래닛] 문자 알림 테스트입니다. 멘토링 안내가 이렇게 도착합니다.");
  return sent.ok ? { ok: true, message: "테스트 문자를 보냈습니다. 휴대폰을 확인해 주세요." } : { error: sent.error };
}
