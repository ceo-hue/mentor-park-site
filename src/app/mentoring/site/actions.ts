"use server";

import { revalidatePath } from "next/cache";
import { randomBytes } from "node:crypto";
import { allEvents, customKey, eventFromDraft, findEventIn, isCustomEvent, newEventSlug } from "@/lib/site/custom-events";
import { findMentor } from "@/content/mentors";
import { siteAdminAccess } from "@/lib/mentoring/auth";
import { COMPANY_LIMITS, type CompanyProfile } from "@/lib/mentoring/company";
import { teamKey } from "@/lib/mentoring/config";
import { CANCEL_REASON_LIMIT, type MentoringInquiry } from "@/lib/mentoring/inquiries";
import { mailEnabled, mailEventMentorMatched, mailEventRequestCancelled, mailNewInquiry, mailProgramInvite, mailProgramNotice } from "@/lib/mentoring/mail";
import { mentorInboxUrl } from "@/lib/mentoring/inbox-link";
import { orgLinkPath } from "@/lib/mentoring/org-access";
import { pushToMentor } from "@/lib/mentoring/push";
import { newManagerKey } from "@/lib/mentoring/report";
import { programManagers } from "@/lib/site/program";
import { adminInvites, orgAccountKey } from "@/lib/site/org-programs";
import { site } from "@/lib/mentoring/mails/layout";
import { getStore, mentorsReady, missingTable } from "@/lib/mentoring/store";
import { TicketError, editTickets, keepLegacyHold, matchLog, moveTicket, recordTicket, redoKey, STALE_TICKET } from "@/lib/mentoring/event-tickets";
import { eventPath, todayKST } from "@/content/events";
import { surveyRecord } from "@/lib/site/event-records";
import { applyKey, companyWroteLast, defaultSurveyMode, isDate, openCrew, posterKey, surveyKey, type ProgramReporter, type SiteOverrideData, type SurveyMode } from "@/lib/site/overrides";
import { imageMime, POSTER_MAX } from "@/lib/site/poster";
import { sanitizeSurvey } from "@/lib/site/survey";
import { siteSettings } from "@/lib/site/settings";

/** 사이트 관리 화면의 저장 동작. 모두 관리자(비밀번호) 또는 사이트 관리자 멘토만 */
export type SiteActionResult = { ok?: boolean; error?: string; message?: string };

const DENIED = { error: "권한이 없습니다. 다시 로그인해 주세요." };
const NO_STORE = { error: "저장소가 연결되지 않았습니다." };
const NO_TABLE = { error: "사이트 관리 표가 아직 없습니다. supabase/site_admin.sql을 먼저 실행해 주세요." };
const FAILED = { error: "저장하지 못했습니다. 잠시 뒤 다시 해 주세요." };

async function ready(): Promise<{ denied: SiteActionResult } | { store: NonNullable<ReturnType<typeof getStore>> }> {
  if (!(await siteAdminAccess())) return { denied: DENIED };
  const store = getStore();
  if (!store) return { denied: NO_STORE };
  return { store };
}

function refresh() {
  revalidatePath("/mentoring/site");
  revalidatePath("/mentoring/admin");
  revalidatePath("/mentoring/mentors");
  revalidatePath("/onair");
  revalidatePath("/mentoring/mentors/[slug]", "page");
  revalidatePath("/events/[slug]", "page");
}

async function saving(work: () => Promise<void>, message: string): Promise<SiteActionResult> {
  try {
    await work();
  } catch (e) {
    if (missingTable(e)) return NO_TABLE;
    console.error("[site admin save]", e);
    return FAILED;
  }
  // 이 서버의 공개 설정 기억을 바로 새로 (다른 서버는 15초 안에)
  await siteSettings(true);
  refresh();
  return { ok: true, message };
}

/** 행사 요청을 바꾼 뒤 다시 그릴 화면 */
function requestsChanged() {
  revalidatePath("/mentoring/org");
  revalidatePath("/mentoring/site");
  revalidatePath("/mentoring/admin");
  revalidatePath("/events/[slug]", "page");
  revalidatePath("/onair");
}

export type TicketAction = {
  /** match: 관리자가 다른 멘토를 직접 매칭 (mentor가 새 멘토) */
  kind: "hold" | "release" | "resend" | "match";
  mentor?: string;
  version: number; position: number; firstWaiting?: number | null; reason: string; notify: boolean;
};

/** 매칭된 새 멘토에게 신청 내용을 메일과 앱 알림으로 보낸다. 메일이 나갔는지 돌려준다 */
async function tellNewMentor(q: MentoringInquiry, ticket: number, waitlist: boolean) {
  const from = q.details?.moved?.from ?? "";
  const [mail] = await Promise.allSettled([
    (async () => mailNewInquiry(q, await mentorInboxUrl(q.mentor), { from: findMentor(from)?.name ?? from, reason: matchLog(q)?.reason ?? "" }))(),
    pushToMentor(q.mentor, {
      title: (q.details?.eventName ?? "행사") + " 멘토 매칭",
      body: "신청 #" + ticket + (waitlist ? " (대기)" : "") + " · " + q.name + " (" + q.organization + ")",
      url: "/mentoring/admin?mentor=" + encodeURIComponent(q.mentor) + "&tab=inquiries",
      tag: "inquiry-" + q.id,
    }),
  ]);
  return mail.status === "fulfilled" && !!mail.value;
}

export async function changeEventTicket(slug: string, id: string, input: TicketAction): Promise<SiteActionResult> {
  const access = await siteAdminAccess();
  if (!access) return DENIED;
  const store = getStore();
  if (!store) return NO_STORE;
  const settings = await siteSettings(true);
  const e = findEventIn(slug, settings);
  if (!e?.tickets) return { error: "멘토 요청을 받는 행사가 아닙니다." };
  const { total, until } = e.tickets;
  const { kind, version, position } = input;
  if (!["hold", "release", "resend", "match"].includes(kind)) return FAILED;
  const mentor = kind === "match" ? String(input.mentor ?? "") : "";
  if (kind === "match" && !openCrew(e, settings).includes(mentor)) return { error: "이 행사에서 요청을 받고 있는 멘토를 골라 주세요. 멘토단에 없거나 숨긴 멘토는 매칭할 수 없습니다." };
  const notify = kind === "resend" || input.notify === true;
  const reason = String(input.reason ?? "").trim().slice(0, CANCEL_REASON_LIMIT);
  if (kind !== "resend" && reason.length < 2) return { error: "처리 사유를 두 글자 이상 적어 주세요." };
  if (notify && !mailEnabled()) return { error: "메일 발송 설정을 확인하거나 안내 메일 선택을 해제해 주세요. 아직 처리되지 않았습니다." };
  const by = access.self?.slug ?? "admin";
  const at = new Date().toISOString();
  try {
    const { result, next, promoted } = await editTickets(store, slug, total, ({ list }) => {
      const row = list.find(r => r.q.id === id);
      if (!row || row.version !== version || row.position !== position) throw new TicketError(STALE_TICKET);
      const { q, held, released } = row;
      const d = q.details!;
      if (kind === "resend" ? !held && !released && !matchLog(q) : released || (kind === "hold" && held)) throw new TicketError(STALE_TICKET);
      if ((kind === "hold" || (held && kind === "resend")) && todayKST() > until)
        throw new TicketError("멘토 변경 기한이 지났습니다. 행사 마감일을 확인해 주세요.");
      const last = d.history?.findLast(h => !!h.mail);
      if (last?.mail === "pending" && Date.now() - Date.parse(last.at) < 120000)
        throw new TicketError("이미 메일을 보내고 있습니다. 잠시 후 확인해 주세요.");
      if (kind === "release" && !row.waitlist && input.firstWaiting !== (list.find(r => r.waitlist)?.ticket ?? null))
        throw new TicketError("대기 순서가 바뀌었습니다. 새로고침 후 배정 대상을 확인해 주세요.");
      if (kind === "match") {
        if (q.mentor === mentor) throw new TicketError("지금 멘토와 다른 멘토를 골라 주세요.");
        moveTicket(q, mentor, { at, by, reason, mail: notify ? "pending" : "skip" });
        return { index: d.history!.length - 1, wasWaiting: row.waitlist };
      }
      keepLegacyHold(q);
      if (kind === "hold") {
        d.cancelled = { at, reason, mailed: null, mentor: q.mentor, quiet: !notify };
        d.redoKey = randomBytes(24).toString("hex");
        q.status = "done";
      } else if (kind === "release") {
        d.released = { at, reason, waitlist: row.waitlist };
        delete d.cancelled;
        delete d.redoKey;
        q.status = "done";
      }
      recordTicket(q, { kind, at, by, mentor: q.mentor, reason: kind === "resend" ? undefined : reason, mail: notify ? "pending" : "skip" });
      return { index: d.history!.length - 1, wasWaiting: row.waitlist };
    });
    const row = next.list.find(r => r.q.id === id)!;
    const d = row.q.details!;
    const matched = kind === "match" || (kind === "resend" && !row.held && !row.released);
    const effect = kind === "match" ? (findMentor(row.q.mentor)?.name ?? row.q.mentor) + " 멘토 매칭 · " + (row.waitlist ? "대기 순번 유지" : "티켓 유지")
      : kind === "hold" ? "멘토 변경 대기 · " + (row.waitlist ? "대기 순번 유지" : "티켓 유지")
      : kind === "resend" ? "안내 메일" : result.wasWaiting ? "대기 신청 취소 · 반환할 티켓 없음"
      : "신청 취소 · 티켓 1장 반환" + (promoted.length ? " · 신청 #" + promoted.join(", #") + " 배정" : " · 잔여 " + next.left + "장");
    const message = "#" + row.ticket + " " + row.q.name + " · " + effect;
    let mailResult = "메일 미발송";
    if (notify) {
      let sent = false;
      try {
        await mentorsReady();
        const key = redoKey(row);
        const from = d.moved?.from ?? "";
        sent = !!await (matched ? mailEventMentorMatched(row.q, {
          from: findMentor(from)?.name ?? from, reason: matchLog(row.q)?.reason ?? "", ticket: row.ticket, waiting: row.waitlist,
          profileUrl: site() + "/mentoring/mentors/" + encodeURIComponent(row.q.mentor),
        }) : mailEventRequestCancelled(row.q, {
          eventUrl: key ? site() + eventPath(slug) + "?redo=" + encodeURIComponent(key) + "#request" : "",
          reason: (d.cancelled ?? d.released)!.reason, until, ticket: row.ticket, final: row.released,
          waiting: d.released?.waitlist ?? row.waitlist,
        }));
      } catch { /* 저장된 상태는 유지하고 실패한 안내만 다시 보낸다. */ }
      mailResult = (matched ? "신청자 " : "") + (sent ? "메일 발송 완료" : "메일 발송 실패 · 안내 메일을 다시 보내 주세요");
      if (kind === "match") mailResult += await tellNewMentor(row.q, row.ticket, row.waitlist) ? " · 새 멘토 메일 발송 완료" : " · 새 멘토 메일 발송 실패 · 멘토에게 직접 알려 주세요";
      try {
        await editTickets(store, slug, total, ({ list }) => {
          const current = list.find(r => r.q.id === id)?.q.details;
          const log = current?.history?.[result.index];
          if (!log || log.at !== at) throw new TicketError(STALE_TICKET);
          log.mail = sent ? "sent" : "failed";
          if (sent && current?.cancelled && current.cancelled.at === d.cancelled?.at) {
            current.cancelled.mailed = new Date().toISOString();
            current.cancelled.quiet = false;
          }
        });
      } catch { mailResult += " · 발송 기록 저장 실패"; }
    }
    requestsChanged();
    return { ok: true, message: message + " · " + mailResult };
  } catch (err) {
    if (err instanceof TicketError) return { error: err.message };
    if (err instanceof Error && err.message.includes("commit_event_requests"))
      return { error: "티켓 저장 기능을 확인해 주세요. Supabase에 event_tickets.sql을 적용해야 합니다." };
    return FAILED;
  }
}

/** 행사 멘토단에서 한 멘토를 잠깐 숨기거나 다시 보인다 (멘토단에는 남는다. 숨긴 동안은 행사 화면에 없고 요청을 받지 않는다) */
export async function setEventMentorPaused(slug: string, mentor: string, paused: boolean): Promise<SiteActionResult> {
  const r = await ready();
  if ("denied" in r) return r.denied;
  const settings = await siteSettings(true);
  const e = findEventIn(String(slug ?? ""), settings);
  if (!e) return { error: "없는 행사입니다." };
  if (!e.mentors.includes(mentor)) return { error: "이 행사 멘토단에 없는 멘토입니다. 새로고침해 주세요." };
  const name = findMentor(mentor)?.name ?? mentor;
  const before = settings.events.get(e.slug) ?? {};
  const list = new Set(before.paused_mentors ?? []);
  if (paused) list.add(mentor);
  else list.delete(mentor);
  const { paused_mentors: _old, ...rest } = before;
  void _old;
  const data: SiteOverrideData = list.size ? { ...rest, paused_mentors: [...list] } : rest;
  const empty = !Object.keys(data).length;
  return saving(
    () => r.store.saveSiteOverride("event", e.slug, empty ? null : data),
    paused ? `${name} 멘토를 이 행사에서 잠깐 숨겼습니다. 다시 켜면 요청을 받습니다.` : `${name} 멘토를 이 행사에 다시 보입니다. 요청을 받습니다.`,
  );
}

/** 멘토를 멘토 소개 목록에서 숨기거나 다시 보인다 */
export async function setMentorHidden(slug: string, hidden: boolean): Promise<SiteActionResult> {
  const r = await ready();
  if ("denied" in r) return r.denied;
  const m = findMentor(slug);
  if (!m) return { error: "없는 멘토입니다." };
  const cur = (await siteSettings(true)).mentors.get(m.slug) ?? {};
  if (!hidden && cur.blacklist) return { error: `${m.name} 멘토는 블랙리스트에 있어 공개할 수 없습니다. 먼저 블랙리스트를 풀어 주세요.` };
  const next: SiteOverrideData = { ...cur, hidden };
  // 처음부터 숨겨 둔 멘토가 아니면 '공개'는 기본값이라 따로 적지 않는다
  if (!hidden && !m.hiddenByDefault) delete next.hidden;
  const empty = !Object.keys(next).length;
  return saving(() => r.store.saveSiteOverride("mentor", m.slug, empty ? null : next), hidden ? `${m.name} 멘토를 숨겼습니다. 멘토 페이지를 닫고 새 신청을 받지 않습니다.` : `${m.name} 멘토를 다시 공개했습니다. 신청을 받습니다.`);
}

/** 블랙리스트 딱지: 관리자에게만 보인다. 붙이면 숨기고, 풀어도 숨긴 채로 둔다 (공개는 따로 켠다) */
export async function setMentorBlacklist(slug: string, on: boolean): Promise<SiteActionResult> {
  const r = await ready();
  if ("denied" in r) return r.denied;
  const m = findMentor(slug);
  if (!m) return { error: "없는 멘토입니다." };
  const cur = (await siteSettings(true)).mentors.get(m.slug) ?? {};
  const next: SiteOverrideData = on ? { ...cur, blacklist: true, hidden: true } : { ...cur };
  if (!on) delete next.blacklist;
  return saving(() => r.store.saveSiteOverride("mentor", m.slug, next), on ? `${m.name} 멘토에 블랙리스트 딱지를 붙이고 숨겼습니다.` : `${m.name} 멘토의 블랙리스트를 풀었습니다. 공개는 아직 꺼져 있습니다.`);
}

/**
 * 행사 공개 설정: hidden이면 행사 페이지를 닫고 안내에서 뺀다.
 * featuredUntil은 멘토 목록 위 안내 마지막 날 (null이면 코드에 적힌 날로)
 */
export async function setEventSettings(slug: string, input: { hidden: boolean; featuredUntil: string | null; surveyMode?: SurveyMode }): Promise<SiteActionResult> {
  const r = await ready();
  if ("denied" in r) return r.denied;
  const e = findEventIn(slug, await siteSettings(true));
  if (!e) return { error: "없는 행사입니다." };
  if (input.featuredUntil !== null && !isDate(input.featuredUntil)) return { error: "안내 마지막 날을 날짜로 골라 주세요." };
  const data: SiteOverrideData = {};
  // 행사에서 잠깐 숨긴 멘토는 공개 설정을 저장해도 그대로 둔다
  const kept = (await siteSettings(true)).events.get(e.slug);
  if (kept?.paused_mentors?.length) data.paused_mentors = kept.paused_mentors;
  if (kept?.mentorings?.length) data.mentorings = kept.mentorings;
  if (kept?.reporters?.length) data.reporters = kept.reporters;
  if (input.hidden) data.hidden = true;
  if (input.featuredUntil && input.featuredUntil !== e.featuredUntil) data.featured_until = input.featuredUntil;
  if (input.surveyMode === "link" && !(e.wrapUp?.survey && e.wrapUp.surveyQr)) return { error: "이 행사에는 구글 · 네이버 설문 링크가 없습니다." };
  if ((input.surveyMode === "site" || input.surveyMode === "link") && input.surveyMode !== defaultSurveyMode(e)) data.survey_mode = input.surveyMode;
  const empty = !Object.keys(data).length;
  // 검토 중인 기관 프로그램을 여기서 열면 승인한 것으로 남긴다
  const record = (await siteSettings(true)).events.get(customKey(e.slug))?.custom;
  if (record?.owner && !input.hidden && record.review?.status !== "approved") {
    const access = await siteAdminAccess();
    await r.store.saveSiteOverride("event", customKey(e.slug), { custom: { ...record, review: { status: "approved", at: new Date().toISOString(), by: access?.self?.slug ?? "admin" } } }).catch((err) => console.error("[org program open]", err));
  }
  return saving(() => r.store.saveSiteOverride("event", e.slug, empty ? null : data), input.hidden ? "행사를 닫았습니다. 행사 페이지와 안내가 보이지 않습니다." : "행사 설정을 저장했습니다.");
}

/** 행사 설문 요약을 저장하거나(summary) 지운다(null). 브라우저에서 만든 요약을 다시 걸러서 저장한다 */
export async function saveEventSurvey(slug: string, summary: unknown | null): Promise<SiteActionResult> {
  const r = await ready();
  if ("denied" in r) return r.denied;
  const e = findEventIn(slug, await siteSettings(true));
  if (!e) return { error: "없는 행사입니다." };
  // 같은 기록에 있는 실제 참석 인원은 그대로 둔다
  const keep = async () => {
    const { attendance } = await surveyRecord(r.store, e.slug);
    return attendance ? { attendance } : {};
  };
  if (summary === null)
    return saving(async () => {
      const rest = await keep();
      await r.store.saveSiteOverride("event", surveyKey(e.slug), rest.attendance ? rest : null);
    }, "설문 요약을 지웠습니다.");
  const clean = sanitizeSurvey(summary);
  if (!clean) return { error: "설문 요약이 너무 크거나 모양이 맞지 않습니다. 파일을 다시 확인해 주세요." };
  if (!clean.questions.length) return { error: "파일에서 질문을 찾지 못했습니다. 첫 줄에 질문 제목이 있는지 확인해 주세요." };
  return saving(async () => r.store.saveSiteOverride("event", surveyKey(e.slug), { ...(await keep()), survey: clean }), `설문 응답 ${clean.responses}개를 요약해 저장했습니다.`);
}

/**
 * 사이트 관리에서 행사 만들기 · 고치기. slug가 없으면 새 행사로 만들고 '준비 중'(숨김)으로 둔다.
 * 공개는 행사 카드의 '행사 페이지 공개'로 따로 한다.
 */
export async function saveCustomEvent(slug: string | null, draft: unknown): Promise<SiteActionResult & { slug?: string }> {
  const r = await ready();
  if ("denied" in r) return r.denied;
  const access = await siteAdminAccess();
  const who = access?.self?.slug ?? "admin";
  const settings = await siteSettings(true);
  const now = new Date().toISOString();
  if (slug) {
    if (!isCustomEvent(slug, settings)) return { error: "여기에서 만든 행사만 고칠 수 있습니다." };
    const made = eventFromDraft(draft, slug);
    if ("error" in made) return made;
    const before = settings.events.get(customKey(slug))!.custom!;
    const res = await saving(() => r.store.saveSiteOverride("event", customKey(slug), { custom: { ...before, event: { ...made.event, poster: before.event.poster }, ...(before.owner ? { invites: adminInvites(before.invites ?? [], made.event, now) } : {}), updated_by: who, updated_at: now } }), "행사 내용을 저장했습니다.");
    return { ...res, slug };
  }
  const made0 = eventFromDraft(draft, "x");
  if ("error" in made0) return made0;
  const taken = (s: string) => allEvents(settings).some((e) => e.slug === s) || settings.events.has(customKey(s)) || settings.events.has(s);
  const picked = newEventSlug((draft as { slug?: unknown } | null)?.slug, made0.event.date, randomBytes(3).toString("hex"), taken);
  if ("error" in picked) return picked;
  const event = { ...made0.event, slug: picked.slug };
  const res = await saving(async () => {
    await r.store.saveSiteOverride("event", customKey(event.slug), { custom: { event, created_by: who, created_at: now, updated_by: who, updated_at: now } });
    await r.store.saveSiteOverride("event", event.slug, { hidden: true });
  }, "행사를 만들었습니다. 내용을 확인한 뒤 '행사 페이지 공개'를 켜 주세요.");
  return { ...res, slug: event.slug };
}

/** 여기에서 만든 행사 지우기: 아직 닫혀 있고(준비 중) 설문 응답이 없을 때만 */
export async function deleteCustomEvent(slug: string): Promise<SiteActionResult> {
  const r = await ready();
  if ("denied" in r) return r.denied;
  const settings = await siteSettings(true);
  if (!isCustomEvent(slug, settings)) return { error: "여기에서 만든 행사만 지울 수 있습니다." };
  if (!settings.events.get(slug)?.hidden) return { error: "공개 중인 행사는 지울 수 없습니다. 먼저 행사 페이지를 닫아 주세요." };
  const answered = await r.store.listSurveyResponses().then((rows) => rows.some((x) => x.event === slug), () => false);
  const record = settings.events.get(surveyKey(slug));
  if (answered || record?.survey || record?.attendance) return { error: "설문 응답이나 참석 기록이 있는 행사는 지울 수 없습니다. 닫아 두면 보이지 않습니다." };
  return saving(async () => {
    await r.store.saveSiteOverride("event", customKey(slug), null);
    await r.store.saveSiteOverride("event", slug, null);
    await syncProgramManagers(r.store, slug, [], []);
    await r.store.saveSiteOverride("event", surveyKey(slug), null);
    await r.store.saveSiteOverride("event", posterKey(slug), null);
  }, "행사를 지웠습니다.");
}

/** 여기에서 만든 행사의 포스터 올리기 (화면에서 줄여 보낸 JPG · PNG · WEBP) */
export async function uploadEventPoster(slug: string, form: FormData): Promise<SiteActionResult & { poster?: string }> {
  const r = await ready();
  if ("denied" in r) return r.denied;
  const settings = await siteSettings(true);
  if (!isCustomEvent(slug, settings)) return { error: "여기에서 만든 행사에만 포스터를 올릴 수 있습니다." };
  const file = form.get("poster");
  if (!(file instanceof File) || !file.size) return { error: "올릴 그림을 골라 주세요." };
  if (file.size > POSTER_MAX) return { error: "그림이 너무 큽니다. 더 작은 그림으로 올려 주세요." };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = imageMime(bytes);
  if (!mime) return { error: "JPG · PNG · WEBP 그림만 올릴 수 있습니다." };
  const access = await siteAdminAccess();
  const at = new Date().toISOString();
  const poster = `/events/${slug}/poster?v=${Date.parse(at).toString(36)}`;
  const record = settings.events.get(customKey(slug))!.custom!;
  const res = await saving(async () => {
    await r.store.saveSiteOverride("event", posterKey(slug), { image: { mime, data: Buffer.from(bytes).toString("base64"), size: bytes.length, at } });
    await r.store.saveSiteOverride("event", customKey(slug), { custom: { ...record, event: { ...record.event, poster }, updated_by: access?.self?.slug ?? "admin", updated_at: at } });
  }, "포스터를 올렸습니다.");
  return res.ok ? { ...res, poster } : res;
}

/** 포스터 내리기: 목록에는 다시 날짜 · 제목 칸이 그려진다 */
export async function removeEventPoster(slug: string): Promise<SiteActionResult> {
  const r = await ready();
  if ("denied" in r) return r.denied;
  const settings = await siteSettings(true);
  if (!isCustomEvent(slug, settings)) return { error: "여기에서 만든 행사만 바꿀 수 있습니다." };
  const access = await siteAdminAccess();
  const record = settings.events.get(customKey(slug))!.custom!;
  return saving(async () => {
    await r.store.saveSiteOverride("event", customKey(slug), { custom: { ...record, event: { ...record.event, poster: "" }, updated_by: access?.self?.slug ?? "admin", updated_at: new Date().toISOString() } });
    await r.store.saveSiteOverride("event", posterKey(slug), null);
  }, "포스터를 내렸습니다.");
}

const text = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);

/** 기업 정보 고치기 (기업이 직접 적는 정보와 같은 칸) */
export async function saveCompanyAdmin(email: string, fields: Partial<Record<keyof typeof COMPANY_LIMITS, string>>): Promise<SiteActionResult> {
  const r = await ready();
  if ("denied" in r) return r.denied;
  const key = teamKey(String(email ?? ""));
  if (!key.includes("@") || key.length > 120) return { error: "이메일이 올바르지 않습니다." };
  const website = text(fields.website, COMPANY_LIMITS.website);
  const c: CompanyProfile = {
    email: key,
    company: text(fields.company, COMPANY_LIMITS.company),
    person: text(fields.person, COMPANY_LIMITS.person),
    title: text(fields.title, COMPANY_LIMITS.title),
    phone: text(fields.phone, COMPANY_LIMITS.phone),
    item: text(fields.item, COMPANY_LIMITS.item),
    target: text(fields.target, COMPANY_LIMITS.target),
    website: website && !/^https?:\/\//i.test(website) ? `https://${website}` : website,
    intro: text(fields.intro, COMPANY_LIMITS.intro),
    updated_at: "",
  };
  if (!c.company && !c.person) return { error: "회사 이름이나 담당자 이름을 적어 주세요." };
  // 고치기 전: 기업이 직접 마지막으로 저장한 때 (관리자가 고친 것은 '기업이 적음'으로 세지 않는다)
  const before = await r.store.getCompany(key).catch(() => null);
  const mark = (await siteSettings(true)).companies.get(key);
  const companyAt = !before ? null : companyWroteLast(before.updated_at, mark) ? before.updated_at : (mark?.company_at ?? null);
  try {
    await r.store.saveCompany(c);
  } catch (e) {
    if (missingTable(e)) return { error: "기업 정보 표가 아직 없습니다. supabase/mentor_companies.sql을 먼저 실행해 주세요." };
    console.error("[site admin company]", e);
    return FAILED;
  }
  // 표시가 없어도(설정 표를 만들기 전) 기업 정보는 이미 저장됐다
  await r.store.saveSiteOverride("company", key, { admin_at: new Date().toISOString(), company_at: companyAt }).catch((e) => {
    if (!missingTable(e)) console.error("[site admin company mark]", e);
  });
  await siteSettings(true);
  revalidatePath("/mentoring/site");
  revalidatePath("/mentoring/company");
  return { ok: true, message: "기업 정보를 저장했습니다." };
}

/* ---------- 프로그램: 멘토링 연결 · 기관 보고 초대 · 가입 신청 ---------- */

type Store = NonNullable<ReturnType<typeof getStore>>;
const cleanEmail = (x: unknown) => String(x ?? "").trim().toLowerCase().slice(0, 120);
const cleanText = (x: unknown, max: number) => String(x ?? "").trim().slice(0, max);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * 프로그램의 보고 담당자를 그 프로그램 멘토링의 담당자로도 맞춘다 (멘토링 보고서 링크를 쓰려고).
 * 프로그램 초대로 들어간 담당자(program 표시)만 넣고 뺀다. 멘토가 직접 넣은 담당자는 건드리지 않는다.
 */
async function syncProgramManagers(store: Store, slug: string, mentorings: readonly string[], reporters: readonly ProgramReporter[]) {
  const linked = new Set(mentorings);
  for (const p of await store.listProjects()) {
    const next = programManagers(p, slug, linked.has(p.id), reporters, newManagerKey);
    if (next) await store.updateProject(p.id, { managers: next.length ? next : null }, p.mentor);
  }
}

async function saveProgram(store: Store, slug: string, patch: Pick<SiteOverrideData, "mentorings" | "reporters">) {
  const settings = await siteSettings(true);
  const before = settings.events.get(slug) ?? {};
  const data: SiteOverrideData = { ...before, ...patch };
  if (!data.mentorings?.length) delete data.mentorings;
  if (!data.reporters?.length) delete data.reporters;
  await store.saveSiteOverride("event", slug, Object.keys(data).length ? data : null);
  await syncProgramManagers(store, slug, data.mentorings ?? [], data.reporters ?? []);
}

/** 프로그램 안에 들어갈 멘토링을 고른다 */
export async function setProgramMentorings(slug: string, ids: string[]): Promise<SiteActionResult> {
  const r = await ready();
  if ("denied" in r) return r.denied;
  const settings = await siteSettings(true);
  const e = findEventIn(String(slug ?? ""), settings);
  if (!e) return { error: "없는 프로그램입니다." };
  const known = new Set((await r.store.listProjects()).map((p) => p.id));
  const list = [...new Set((Array.isArray(ids) ? ids : []).map(String))].filter((id) => known.has(id)).slice(0, 30);
  return saving(() => saveProgram(r.store, e.slug, { mentorings: list }),
    list.length ? `멘토링 ${list.length}개를 이 프로그램에 넣었습니다.` : "이 프로그램의 멘토링 연결을 모두 뺐습니다.");
}

async function invite(store: Store, slug: string, input: { name: string; email: string; org: string; title: string }, sendMail: boolean) {
  const settings = await siteSettings(true);
  const e = findEventIn(slug, settings);
  if (!e) return { error: "없는 프로그램입니다." } as const;
  const before = settings.events.get(e.slug)?.reporters ?? [];
  const reporter: ProgramReporter = { name: input.name, email: input.email, ...(input.org ? { org: input.org } : {}), ...(input.title ? { title: input.title } : {}), at: new Date().toISOString() };
  const exists = before.find((x) => teamKey(x.email) === input.email);
  const reporters = exists ? before.map((x) => (x === exists ? { ...reporter, at: exists.at } : x)) : [...before, reporter].slice(0, 20);
  await saveProgram(store, e.slug, { reporters });
  let mailed = false;
  if (sendMail && mailEnabled()) {
    try {
      await mailProgramInvite({ to: input.email, name: input.name, program: e.title, url: `${site()}${orgLinkPath(input.email)}` });
      mailed = true;
    } catch (err) {
      console.error("[program invite mail]", err);
    }
  }
  return { event: e, mailed, updated: Boolean(exists) } as const;
}

function reporterInput(raw: { name?: unknown; email?: unknown; org?: unknown; title?: unknown }) {
  const email = cleanEmail(raw.email);
  const name = cleanText(raw.name, 40);
  if (!name) return { error: "담당자 이름을 적어 주세요." } as const;
  if (!EMAIL_RE.test(email)) return { error: "이메일을 확인해 주세요." } as const;
  return { name, email, org: cleanText(raw.org, 80), title: cleanText(raw.title, 40) } as const;
}

/** 기관 담당자를 프로그램 현황 보기에 초대한다 (같은 이메일이면 이름 · 기관 · 직함만 고친다) */
export async function inviteProgramReporter(slug: string, raw: { name?: unknown; email?: unknown; org?: unknown; title?: unknown }, sendMail: boolean): Promise<SiteActionResult> {
  const r = await ready();
  if ("denied" in r) return r.denied;
  const input = reporterInput(raw);
  if ("error" in input) return input;
  let result: Awaited<ReturnType<typeof invite>> | null = null;
  const saved = await saving(async () => { result = await invite(r.store, String(slug ?? ""), input, sendMail); }, "");
  if (saved.error) return saved;
  const done = result as Awaited<ReturnType<typeof invite>> | null;
  if (!done || "error" in done) return { error: done?.error ?? FAILED.error };
  return { ok: true, message: `${input.name} 님을 ${done.updated ? "다시 저장" : "초대"}했습니다.${done.mailed ? " 초대 메일을 보냈습니다." : sendMail ? " 메일은 보내지 못했습니다(메일 설정 확인)." : ""}` };
}

/** 프로그램 보고 담당자를 뺀다 (그 프로그램 멘토링의 담당자 칸에서도 빠진다) */
export async function removeProgramReporter(slug: string, email: string): Promise<SiteActionResult> {
  const r = await ready();
  if ("denied" in r) return r.denied;
  const settings = await siteSettings(true);
  const e = findEventIn(String(slug ?? ""), settings);
  if (!e) return { error: "없는 프로그램입니다." };
  const key = cleanEmail(email);
  const reporters = (settings.events.get(e.slug)?.reporters ?? []).filter((x) => teamKey(x.email) !== key);
  return saving(() => saveProgram(r.store, e.slug, { reporters }), "보고 담당자를 뺐습니다. 이제 이 프로그램 현황을 보지 못합니다.");
}

/** 기관 가입 신청을 승인한다: 고른 프로그램의 보고 담당자로 초대하고 신청을 처리함으로 옮긴다 */
export async function approveOrgApplication(email: string, program: string, trusted = false): Promise<SiteActionResult> {
  const r = await ready();
  if ("denied" in r) return r.denied;
  const key = applyKey("org", cleanEmail(email));
  const settings = await siteSettings(true);
  const app = settings.companies.get(key)?.application;
  if (!app) return { error: "신청을 찾지 못했습니다. 새로고침해 주세요." };
  const now = new Date().toISOString();
  const acctKey = orgAccountKey(app.email);
  const before = settings.companies.get(acctKey)?.org_account;
  try {
    // 기관 계정: 이제 기관 워크스페이스에서 프로그램을 직접 열 수 있다
    await r.store.saveSiteOverride("company", acctKey, { org_account: { name: app.name, org: app.org, title: app.title, at: before?.at ?? now, trusted: Boolean(trusted), trusted_at: trusted ? now : null } });
  } catch (e) {
    if (missingTable(e)) return NO_TABLE;
    console.error("[org approve]", e);
    return FAILED;
  }
  await siteSettings(true);
  let res: SiteActionResult;
  if (program) {
    res = await inviteProgramReporter(program, { name: app.name, email: app.email, org: app.org, title: app.title }, true);
    if (res.error) return res;
  } else {
    let mailed = false;
    if (mailEnabled()) {
      try {
        await mailProgramNotice({ to: app.email, name: app.name, subject: "기관 회원 승인 안내", title: "기관 승인", text: `${app.org} 기관 회원으로 승인되었습니다.\n기관 워크스페이스에서 행사 · 교육 · 멘토링 프로그램을 직접 열 수 있습니다.${trusted ? "\n신뢰 기관으로 등록되어 만든 프로그램은 바로 게시됩니다." : "\n만든 프로그램은 운영자 검토 뒤 게시됩니다."}`, url: `${site()}${orgLinkPath(app.email)}`, button: "기관 워크스페이스 열기" });
        mailed = true;
      } catch (e) {
        console.error("[org approve mail]", e);
      }
    }
    res = { ok: true, message: `${app.name} 님을 기관 회원으로 승인했습니다.${mailed ? " 안내 메일을 보냈습니다." : ""}` };
  }
  await r.store.saveSiteOverride("company", key, { application: { ...app, done: { at: now, how: "approved", ...(program ? { program } : {}) } } }).catch(() => {});
  await siteSettings(true);
  refresh();
  return res;
}

/** 기관 계정 만들기 · 신뢰 기관 켜고 끄기 (신뢰 기관이 만든 프로그램은 검토 없이 바로 게시된다) */
export async function setOrgAccount(email: string, change: { trusted?: boolean; create?: { name: string; org: string; title: string } }): Promise<SiteActionResult> {
  const r = await ready();
  if ("denied" in r) return r.denied;
  const mail = cleanEmail(email);
  if (!EMAIL_RE.test(mail)) return { error: "이메일을 확인해 주세요." };
  const key = orgAccountKey(mail);
  const before = (await siteSettings(true)).companies.get(key)?.org_account;
  const now = new Date().toISOString();
  const base = before ?? (change.create ? { name: cleanText(change.create.name, 40), org: cleanText(change.create.org, 80), title: cleanText(change.create.title, 40), at: now, trusted: false } : null);
  if (!base) return { error: "기관 계정이 없습니다. 먼저 계정을 만들어 주세요." };
  const trusted = change.trusted ?? base.trusted;
  const next = { ...base, trusted, trusted_at: trusted ? (base.trusted ? base.trusted_at ?? now : now) : null };
  return saving(
    () => r.store.saveSiteOverride("company", key, { org_account: next }),
    !before ? `${base.name} 님 기관 계정을 만들었습니다. 이제 프로그램을 직접 열 수 있습니다.` : trusted ? `${base.name} 님을 신뢰 기관으로 정했습니다. 만든 프로그램이 승인 없이 바로 게시됩니다.` : `${base.name} 님 신뢰 기관을 껐습니다. 이제 만든 프로그램은 검토 뒤 게시됩니다.`,
  );
}

/** 기관이 연 프로그램 승인(공개) · 반려 (반려는 닫힌 채로 기관에 의견을 보낸다) */
export async function reviewOrgProgram(slug: string, approve: boolean, note: string): Promise<SiteActionResult> {
  const r = await ready();
  if ("denied" in r) return r.denied;
  const settings = await siteSettings(true);
  const key = customKey(String(slug ?? ""));
  const record = settings.events.get(key)?.custom;
  if (!record?.owner) return { error: "기관이 연 프로그램이 아닙니다." };
  const memo = cleanText(note, 300);
  if (!approve && !memo) return { error: "반려 사유를 적어 주세요. 기관 담당자에게 전달됩니다." };
  const access = await siteAdminAccess();
  const now = new Date().toISOString();
  const row = settings.events.get(record.event.slug) ?? {};
  const { hidden: _h, ...rest } = row;
  void _h;
  const res = await saving(async () => {
    await r.store.saveSiteOverride("event", key, { custom: { ...record, review: { status: approve ? "approved" : "rejected", at: now, by: access?.self?.slug ?? "admin", ...(memo ? { note: memo } : {}) } } });
    await r.store.saveSiteOverride("event", record.event.slug, approve ? (Object.keys(rest).length ? rest : null) : { ...rest, hidden: true });
  }, approve ? "승인했습니다. 프로그램 페이지가 열리고 광장에 보입니다." : "반려했습니다. 기관 담당자에게 사유를 보냅니다.");
  if (res.ok && mailEnabled()) {
    const title = [record.event.titleLead, record.event.title, record.event.subtitle].filter(Boolean).join(" ");
    await mailProgramNotice({
      to: record.owner.email,
      name: record.owner.name,
      subject: `${title} 프로그램 ${approve ? "승인" : "반려"} 안내`,
      title: approve ? "프로그램 승인" : "프로그램 반려",
      text: approve ? `'${title}' 프로그램이 승인되어 게시되었습니다.\n광장과 프로그램 페이지에서 볼 수 있습니다.` : `'${title}' 프로그램을 게시하기 전에 보완이 필요합니다.\n\n운영자 의견: ${memo}\n\n기관 워크스페이스에서 내용을 고쳐 저장하면 다시 검토를 요청합니다.`,
      url: `${site()}/mentoring/org`,
      button: "기관 워크스페이스 열기",
    }).catch((e) => console.error("[program review mail]", e));
  }
  return res;
}

/** 가입 신청을 처리함으로 넘긴다 (메일은 보내지 않는다) */
export async function dismissApplication(kind: "mentor" | "org", email: string): Promise<SiteActionResult> {
  const r = await ready();
  if ("denied" in r) return r.denied;
  const key = applyKey(kind === "mentor" ? "mentor" : "org", cleanEmail(email));
  const app = (await siteSettings(true)).companies.get(key)?.application;
  if (!app) return { error: "신청을 찾지 못했습니다. 새로고침해 주세요." };
  return saving(() => r.store.saveSiteOverride("company", key, { application: { ...app, done: { at: new Date().toISOString(), how: "dismissed" } } }), "신청을 처리함으로 옮겼습니다.");
}
