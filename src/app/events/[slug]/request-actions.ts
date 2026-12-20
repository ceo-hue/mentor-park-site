"use server";

import { after } from "next/server";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { eventName, todayKST } from "@/content/events";
import { findMentor } from "@/content/mentors";
import { readContact } from "@/lib/mentoring/inquiry-form";
import { mentorInboxUrl } from "@/lib/mentoring/inbox-link";
import { editTickets, keepLegacyHold, recordTicket, redoKey, TicketError, STALE_TICKET } from "@/lib/mentoring/event-tickets";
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
  ok?: { ticket: number; position: number; mentor: string; waitlist: boolean; again: boolean; /** 취소된 요청을 다른 멘토로 다시 고름 */ moved?: boolean };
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
  const settings = await siteSettings(true);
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

  const redo = String(form.get("redo") ?? "");
  try {
    const { result, next } = await editTickets(store, slug, total, ({ list, left }, rows, attempt) => {
      const mine = list.find(r => !r.released && r.q.email.toLowerCase() === contact.email.toLowerCase());
      if (redo) {
        const held = list.find(r => redoKey(r) === redo);
        if (!held) throw new TicketError("이미 처리되었거나 만료된 멘토 변경 링크입니다.");
        if (held.q.email.toLowerCase() !== contact.email.toLowerCase()) throw new TicketError("신청한 이메일 주소를 확인해 주세요.");
        const q = held.q;
        if (q.mentor === mentor.slug) throw new TicketError("기존 멘토와 다른 멘토를 골라 주세요.");
        const d = q.details!;
        keepLegacyHold(q);
        if (q.note && q.note !== WAITLIST_NOTE) (d.previousNotes ??= []).push({ mentor: q.mentor, note: q.note });
        q.note = "";
        d.moved = { from: q.mentor, at: new Date().toISOString() };
        delete d.cancelled;
        delete d.redoKey;
        q.mentor = mentor.slug;
        q.status = "requested";
        recordTicket(q, { kind: "move", at: d.moved.at, by: "applicant", mentor: q.mentor });
        return { id: q.id, again: false, moved: true };
      }
      if (mine?.held) throw new TicketError("멘토 변경 대기 중입니다. 안내 메일이나 MY에서 다른 멘토를 선택해 주세요.");
      if (mine) return { id: mine.q.id, again: true, moved: false };
      if (list.some(r => r.q.id === contact.id)) throw new TicketError(STALE_TICKET);
      if (!left && attempt === 0) throw new TicketError("티켓이 모두 나가 요청을 마감했습니다.");
      const ticket = (list.at(-1)?.ticket ?? 0) + 1;
      const details = { event: slug, eventName: (eventName(e) + " " + e.subtitle).trim(), ticket };
      rows.push({ ...contact, mentor: mentor.slug, kind: "mentoring", details, status: "requested", note: "", created_at: new Date().toISOString() });
      return { id: contact.id, again: false, moved: false };
    });
    const { q, ticket, position, waitlist } = next.list.find(r => r.q.id === result.id)!;
    if (!result.again) {
      after(async () => {
        await Promise.allSettled([
          pushToMentor(q.mentor, {
            title: (q.details?.eventName ?? eventName(e)) + " 멘토 요청",
            body: "신청 #" + ticket + (waitlist ? " (대기)" : "") + " · " + q.name + " (" + q.organization + ")",
            url: "/mentoring/admin?mentor=" + encodeURIComponent(q.mentor) + "&tab=inquiries",
            tag: "inquiry-" + q.id,
          }),
          (async () => {
            if (!mailEnabled()) return;
            const adminUrl = await mentorInboxUrl(q.mentor);
            await mentorsReady();
            await Promise.allSettled([mailNewInquiry(q, adminUrl), mailInquiryReceived(q)]);
          })(),
        ]);
      });
      for (const path of ["/events/" + slug, "/mentoring/admin", "/mentoring/site", "/mentoring/org", "/onair"]) revalidatePath(path);
    }
    return { ok: { ticket, position, mentor: q.mentor, waitlist, again: result.again, moved: result.moved }, left: next.left };
  } catch (err) {
    if (err instanceof TicketError) return { error: err.message };
    return { error: "요청을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }
}
