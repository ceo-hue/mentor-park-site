"use server";

import { after } from "next/server";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { eventName, todayKST } from "@/content/events";
import { findMentor } from "@/content/mentors";
import { readContact } from "@/lib/mentoring/inquiry-form";
import { mentorInboxUrl } from "@/lib/mentoring/inbox-link";
import { WAITLIST_NOTE } from "@/lib/mentoring/inquiries";
import { mailEnabled, mailInquiryReceived, mailNewInquiry } from "@/lib/mentoring/mail";
import { pushToMentor } from "@/lib/mentoring/push";
import { getStore, mentorsReady } from "@/lib/mentoring/store";
import { findEventIn } from "@/lib/site/custom-events";
import { eventHidden } from "@/lib/site/overrides";
import { clientIp, rateLimiter } from "@/lib/site/rate-limit";
import { siteSettings } from "@/lib/site/settings";
import { mentorHidden, pausedMentorsOf } from "@/lib/site/overrides";

/** 행사 멘토 요청 결과: 티켓 번호(들어온 차례), 티켓이 다 나간 뒤면 대기, 남은 티켓 */
export type EventRequestState = {
  error?: string;
  ok?: { ticket: number; mentor: string; waitlist: boolean; again: boolean; /** 취소된 요청을 다른 멘토로 다시 고름 */ moved?: boolean };
  left?: number;
};

/** 같은 주소(IP)에서 10분에 30번까지 (행사장 와이파이처럼 여럿이 한 주소를 써도 걸리지 않게) */
const over = rateLimiter(10 * 60_000);

/**
 * 행사 페이지의 멘토 요청. 고른 멘토의 문의함에 '멘토링 요청'으로 들어가고, 누르는 순간 티켓이 한 장 줄어든다.
 * 같은 이메일은 한 번만 (다시 누르면 받은 티켓 번호를 다시 알려 준다).
 * 거의 같은 때 여러 명이 눌러 티켓보다 많이 들어오면, 늦게 들어온 요청은 대기로 접수한다.
 */
export async function requestEventMentoring(slug: string, _state: EventRequestState, form: FormData): Promise<EventRequestState> {
  const settings = await siteSettings();
  const e = findEventIn(String(slug ?? ""), settings);
  if (!e || eventHidden(e.slug, settings) || !e.tickets) return { error: "지금은 멘토 요청을 받지 않습니다." };
  const total = e.tickets.total;
  if (todayKST() > e.tickets.until) return { error: "요청 기간이 끝났습니다.", left: 0 };
  const mentorSlug = String(form.get("mentor") ?? "");
  const mentor = e.mentors.includes(mentorSlug) ? findMentor(mentorSlug) : undefined;
  if (!mentor) return { error: "요청할 멘토를 골라 주세요." };
  // 사이트 관리에서 숨긴 멘토는 행사 화면에 없고 요청도 받지 않는다
  if (mentorHidden(mentor.slug, settings) || pausedMentorsOf(e.slug, settings).includes(mentor.slug)) return { error: "지금은 요청을 받지 않는 멘토입니다. 다른 멘토를 골라 주세요." };
  const contact = readContact(form);
  if ("error" in contact) return { error: contact.error };
  // 행사 요청은 소속이 꼭 있어야 한다 (예비창업자는 '예비창업자', 창업했다면 기업명)
  if (!contact.organization) return { error: "소속을 적어 주세요. 예비창업자는 ‘예비창업자’, 창업했다면 기업명을 적습니다." };
  if (over(`ip:${clientIp(await headers())}`, 30)) return { error: "잠시 뒤에 다시 눌러 주세요." };
  const store = getStore();
  if (!store) return { error: "지금은 요청을 받을 수 없습니다. 잠시 후 다시 시도해 주세요." };

  try {
    const before = await store.listEventRequests(e.slug);
    const mine = before.findIndex((q) => q.email.toLowerCase() === contact.email.toLowerCase());
    // 운영자가 취소한 요청이면: 잡아 둔 티켓 그대로 고른 멘토만 바꾼다 (취소 메일의 '다른 멘토 고르기')
    const redo = String(form.get("redo") ?? "");
    if (redo && (mine < 0 || before[mine].id !== redo)) {
      const held = before.find((q) => q.id === redo);
      if (held?.details?.cancelled) return { error: "취소 안내 메일을 받은 이메일로 요청해 주세요." };
    }
    if (mine >= 0 && before[mine].details?.cancelled) {
      const row = before[mine];
      const ticket = mine + 1;
      const waitlist = ticket > total;
      const details = { ...row.details, cancelled: null, moved: { from: row.mentor, at: new Date().toISOString() } };
      await store.updateMentoringInquiry(row.mentor, row.id, {
        mentor: mentor.slug,
        details,
        status: "requested",
        note: waitlist ? WAITLIST_NOTE : "",
        name: contact.name,
        organization: contact.organization,
        phone: contact.phone,
        message: contact.message,
      });
      const inquiry = { ...contact, id: row.id, mentor: mentor.slug, kind: "mentoring" as const, details: { ...details, ticket, waitlist } };
      if (mailEnabled()) {
        const adminUrl = await mentorInboxUrl(mentor.slug);
        await mentorsReady();
        await Promise.allSettled([mailNewInquiry(inquiry, adminUrl), mailInquiryReceived(inquiry)]);
      }
      after(() =>
        pushToMentor(mentor.slug, {
          title: `${row.details?.eventName ?? eventName(e)} 멘토 요청`,
          body: `${waitlist ? "대기" : `티켓 ${ticket}번`} · ${contact.name}${contact.organization ? ` (${contact.organization})` : ""}`,
          url: `/mentoring/admin?mentor=${encodeURIComponent(mentor.slug)}&tab=inquiries`,
          tag: `inquiry-${row.id}`,
        }),
      );
      revalidatePath(`/events/${e.slug}`);
      revalidatePath("/mentoring/admin");
      revalidatePath("/mentoring/site");
      return { ok: { ticket, mentor: mentor.slug, waitlist, again: false, moved: true }, left: Math.max(0, total - before.length) };
    }
    if (mine >= 0) {
      return { ok: { ticket: mine + 1, mentor: before[mine].mentor, waitlist: mine >= total, again: true }, left: Math.max(0, total - before.length) };
    }
    if (before.length >= total) return { error: "티켓이 모두 나가 요청을 마감했습니다.", left: 0 };

    // 같은 이름의 행사가 여럿일 수 있어 부제까지 붙인다 (문의함 · 메일에 보인다)
    const details = { event: e.slug, eventName: `${eventName(e)} ${e.subtitle}`.trim() };
    const created = await store.createMentoringInquiry({ ...contact, mentor: mentor.slug, kind: "mentoring", details });
    const rows = await store.listEventRequests(e.slug);
    const index = rows.findIndex((q) => q.id === contact.id);
    const ticket = index >= 0 ? index + 1 : rows.length;
    const waitlist = ticket > total;

    if (created) {
      if (waitlist) await store.updateMentoringInquiry(mentor.slug, contact.id, { note: WAITLIST_NOTE });
      const inquiry = { ...contact, mentor: mentor.slug, kind: "mentoring" as const, details: { ...details, ticket, waitlist } };
      if (mailEnabled()) {
        // 본인 이메일로 가는 알림이면 버튼을 누르는 대로 로그인되어 문의함이 열린다
        const adminUrl = await mentorInboxUrl(mentor.slug);
        // 멘토 채널 이메일(관리 화면에서 정한 값)로 보내도록 최신 프로필을 먼저 읽는다
        await mentorsReady();
        await Promise.allSettled([mailNewInquiry(inquiry, adminUrl), mailInquiryReceived(inquiry)]);
      }
      after(() =>
        pushToMentor(mentor.slug, {
          title: `${details.eventName} 멘토 요청`,
          body: `${waitlist ? "대기" : `티켓 ${ticket}번`} · ${contact.name}${contact.organization ? ` (${contact.organization})` : ""}`,
          url: `/mentoring/admin?mentor=${encodeURIComponent(mentor.slug)}&tab=inquiries`,
          tag: `inquiry-${contact.id}`,
        }),
      );
    }
    revalidatePath(`/events/${e.slug}`);
    revalidatePath("/mentoring/admin");
    return { ok: { ticket, mentor: mentor.slug, waitlist, again: !created }, left: Math.max(0, total - rows.length) };
  } catch (err) {
    console.error("[event request]", err);
    return { error: "요청을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }
}
