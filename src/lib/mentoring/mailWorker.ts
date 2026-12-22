import { planProjectMail } from "./mails/project";
import { randomUUID } from "node:crypto";
import { findMentor, mentors } from "@/content/mentors";
import { groupWhen, managerCall, teamKey, todayKST, type Booking, type GroupSignup, type MailLogEntry, type Project } from "./config";
import { buildGroupReminder, buildReminder, mailEnabled, mailGroupReminder, mailReminder, mailReport, sendMail } from "./mail";
import { addDate, isPromo, kstAt, MAX_TRIES, nightKST, type QueuedMail } from "./mailQueue";
import { buildReport, reportFiles, reportPath } from "./report";
import { followUpPatch, sameContact } from "./contacts";
import { getStore, ifMissing, mentorsReady, type AnyStore } from "./store";
import { sendText } from "./sms";
import { groupReminderText, reminderText } from "./smsText";

/**
 * 예약 메일 발송기. /api/mentoring/mail-tick(5분마다)과 관리 화면을 열 때 돈다.
 * 1) 앞으로 7일 안의 멘토링에 전날 알림을 만들어 둔다 (이미 만든 것은 다시 만들지 않는다)
 * 2) 보낼 시각이 된 메일을 한 통씩 맡아서(claim) 보낸다 → 두 곳에서 동시에 돌아도 한 번만 나간다
 */
const base = (origin?: string) => (process.env.SITE_URL || origin || "https://onairplanet.com").replace(/\/$/, "");
const REMINDER_DAYS = 7;
const BATCH = 15;
const RETRY_MINUTES = 10;

const local = globalThis as typeof globalThis & { onairMailTick?: number };

export type TickResult = { reminders: number; sent: number; failed: number; cancelled: number; skipped?: string };

/** 너무 자주 불리면 (20초 안) 건너뛴다 */
export async function runMailTick(origin?: string, force = false): Promise<TickResult> {
  const result: TickResult = { reminders: 0, sent: 0, failed: 0, cancelled: 0 };
  const store = getStore();
  if (!store) return { ...result, skipped: "store" };
  if (!mailEnabled()) return { ...result, skipped: "mail" };
  if (!force && local.onairMailTick && Date.now() - local.onairMailTick < 20_000) return { ...result, skipped: "recent" };
  local.onairMailTick = Date.now();
  await mentorsReady();
  try {
    result.reminders = await makeReminders(store);
  } catch (e) {
    console.error("[mentoring reminders]", e);
  }
  let due: QueuedMail[] = [];
  try {
    due = await store.dueMail(new Date().toISOString(), BATCH);
  } catch (e) {
    // 예약 메일 표가 아직 없으면 조용히 넘어간다
    console.error("[mentoring mail queue]", e);
    return { ...result, skipped: "table" };
  }
  for (const q of due) {
    const r = await deliver(store, q, base(origin));
    if (r === "sent") result.sent++;
    else if (r === "failed") result.failed++;
    else if (r === "cancelled") result.cancelled++;
  }
  return result;
}

/** 지금 바로 한 통 (관리 화면의 '지금 보내기') */
export async function deliverNow(id: string, mentor: string, origin?: string) {
  const store = getStore();
  if (!store) return "failed" as const;
  const q = await store.updateQueuedMail(id, { send_at: new Date().toISOString() }, { mentor, from: "scheduled" });
  if (!q) return "skip" as const;
  return deliver(store, q, base(origin));
}

type Outcome = { subject: string | false } | { cancel: string };

async function deliver(store: AnyStore, q: QueuedMail, site: string): Promise<"sent" | "failed" | "cancelled" | "skip" | "retry"> {
  // 늦어지거나 다시 보내다가 밤이 된 광고성 메일은 아침 8시로 미룬다
  if (isPromo(q) && nightKST(new Date().toISOString())) {
    const today = todayKST();
    const hour = new Date(Date.now() + 9 * 3_600_000).getUTCHours();
    await store.updateQueuedMail(q.id, { send_at: kstAt(hour >= 21 ? addDate(today, 1) : today, 8), error: "광고성 메일이라 밤에는 보내지 않고 아침 8시로 미뤘습니다." }, { from: "scheduled" }).catch((e) => console.error(e));
    return "retry";
  }
  const claimed = await store.updateQueuedMail(q.id, { status: "sending", tries: q.tries + 1 }, { from: "scheduled" }).catch((e) => {
    console.error("[mentoring mail queue claim]", e);
    return null;
  });
  if (!claimed) return "skip";
  let outcome: Outcome;
  try {
    outcome = await compose(store, q, site);
  } catch (e) {
    console.error("[mentoring mail queue send]", e);
    outcome = { subject: false };
  }
  if ("cancel" in outcome) {
    await store.updateQueuedMail(q.id, { status: "cancelled", error: outcome.cancel.slice(0, 500) }).catch((e) => console.error(e));
    return "cancelled";
  }
  if (outcome.subject) {
    await store.updateQueuedMail(q.id, { status: "sent", sent_at: new Date().toISOString(), subject: outcome.subject.slice(0, 300), error: "" }).catch((e) => console.error(e));
    await applyEffects(store, q, outcome.subject).catch((e) => console.error("[mentoring mail queue effects]", e));
    return "sent";
  }
  const tries = q.tries + 1;
  if (tries >= MAX_TRIES) {
    await store.updateQueuedMail(q.id, { status: "failed", error: "여러 번 보내 보았지만 보내지 못했습니다. 메일 발송 설정을 확인해 주세요." }).catch((e) => console.error(e));
    return "failed";
  }
  await store
    .updateQueuedMail(q.id, { status: "scheduled", send_at: new Date(Date.now() + RETRY_MINUTES * 60_000).toISOString(), error: `보내지 못해 ${RETRY_MINUTES}분 뒤 다시 보냅니다.` })
    .catch((e) => console.error(e));
  return "retry";
}

type ReminderPlan =
  | { cancel: string }
  | { kind: "booking"; booking: Booking; url: string; project: Project | null; sms: boolean }
  | { kind: "group"; args: Parameters<typeof mailGroupReminder>[0]; signup: GroupSignup; sms: boolean };

/** 전날 알림: 지금 상태로 보낼 수 있는지 보고 메일 재료를 모은다 (보내기와 미리보기가 같이 쓴다) */
async function planReminder(store: AnyStore, q: QueuedMail, job: Extract<QueuedMail["job"], { t: "reminder-booking" | "reminder-group" }>, site: string): Promise<ReminderPlan> {
  // 설정을 못 읽으면 보내지 않고 다시 해 본다 (알림을 꺼 둔 멘토에게 보내면 안 되므로)
  const settings = await store.getMailSettings(q.mentor);
  if (!settings.reminder) return { cancel: "전날 알림을 꺼 두어 보내지 않았습니다." };
  if (job.t === "reminder-booking") {
    const b = (await store.listBookings(q.mentor)).find((x) => x.id === job.id);
    if (!b || b.status !== "confirmed") return { cancel: "예약이 취소되어 보내지 않았습니다." };
    if (b.date !== job.date || b.hour !== job.hour) return { cancel: "일정이 바뀌어 보내지 않았습니다. 바뀐 일정으로 새 알림이 나갑니다." };
    const project = b.project ? await store.getProject(b.project) : null;
    return { kind: "booking", booking: b, url: `${site}/mentoring/request/${b.token}`, project, sms: settings.sms };
  }
  const [project, signups] = await Promise.all([store.getProject(job.project), store.listGroupSignups(q.mentor)]);
  const s = signups.find((x) => x.id === job.signup);
  const g = project?.groups?.find((x) => x.id === (s?.group_id ?? job.group));
  if (!project || !s || s.status !== "confirmed" || !g || s.group_id !== job.group) return { cancel: "그룹 신청이 취소되거나 바뀌어 보내지 않았습니다." };
  if (g.date !== job.date || (g.start ?? "") !== job.start) return { cancel: "그룹 일정이 바뀌어 보내지 않았습니다. 바뀐 일정으로 새 알림이 나갑니다." };
  const crew = new Map((project.crew ?? []).map((c) => [c.id, c]));
  const args = {
    mentor: project.mentor,
    to: s.email,
    name: s.name,
    projectName: project.name,
    date: g.date,
    group: {
      name: g.name,
      when: groupWhen(g),
      mode: g.mode,
      place: g.place,
      note: g.note,
      mentors: g.mentors.map((id) => crew.get(id)).filter(Boolean).map((c) => `${c!.name}${c!.org ? ` (${c!.org})` : ""}`),
    },
  };
  return { kind: "group", args, signup: s, sms: settings.sms };
}

/** 예약메일 미리보기: 보내는 순간에 만들 메일을 지금 상태로 만들어 본다 (보내지 않는다) */
export async function previewJob(store: AnyStore, q: QueuedMail, site: string): Promise<{ html?: string; note?: string }> {
  const job = q.job;
  if(job?.t==="project-notice"){
    const plan=await planProjectMail(store,job,q.to_email,site);
    return "cancel" in plan?{note:plan.cancel}:{html:plan.html};
  }
  if (!job || job.t === "report") return { note: "진행 현황 보고는 보내는 순간의 최신 현황으로 만들어 보냅니다." };
  const plan = await planReminder(store, q, job, site);
  if ("cancel" in plan) return { note: `지금 상태라면 ${plan.cancel.replace("보내지 않았습니다", "보내지 않습니다")}` };
  const mail = plan.kind === "booking" ? buildReminder(plan.booking, plan.url, plan.project ?? undefined) : buildGroupReminder(plan.args);
  return { html: mail.html };
}

/** 보낼 메일을 만들어 보낸다. 보내면 안 되는 사정이 생겼으면 cancel */
async function compose(store: AnyStore, q: QueuedMail, site: string): Promise<Outcome> {
  // 확정 예약에 딸린 메일: 그사이 예약이 취소됐으면 보내지 않는다
  const guard = q.effects.find((e) => e.t === "booking-log" && e.confirmed);
  if (guard && guard.t === "booking-log") {
    const b = (await store.listBookings(q.mentor)).find((x) => x.id === guard.id);
    if (!b || b.status !== "confirmed") return { cancel: "예약이 취소되어 보내지 않았습니다." };
  }
  const job = q.job;
  if (!job) {
    const ok = await sendMail(q.to_email, q.subject, q.html, q.attachments.map((a) => ({ filename: a.filename, content: Buffer.from(a.content, "base64"), cid: a.cid })), q.reply_to || undefined);
    return { subject: ok ? q.subject : false };
  }
  if(job.t==="project-notice"){
    const plan=await planProjectMail(store,job,q.to_email,site);
    if("cancel" in plan) return plan;
    const sent=await sendMail(q.to_email,plan.subject,plan.html);
    return {subject:sent?plan.subject:false};
  }
  if (job.t === "reminder-booking" || job.t === "reminder-group") {
    const plan = await planReminder(store, q, job, site);
    if ("cancel" in plan) return plan;
    if (plan.kind === "booking") {
      const b = plan.booking;
      const subject = await mailReminder(b, plan.url, plan.project ?? undefined);
      if (subject) {
        // 메일이 나간 뒤에만 문자도 (메일을 다시 시도할 때 문자가 겹치지 않게)
        const sms = plan.sms && (await sendText(b.phone, reminderText(b, plan.url)));
        const entry: MailLogEntry = { at: new Date().toISOString(), kind: "reminder", subject, ...(sms ? { sms } : {}) };
        await store.updateBooking(b.id, { mail_log: [...(b.mail_log ?? []), entry] }).catch((e) => console.error(e));
      }
      return { subject };
    }
    const s = plan.signup;
    const subject = await mailGroupReminder(plan.args);
    if (subject) {
      const sms = plan.sms && (await sendText(s.phone, groupReminderText(plan.args)));
      const entry: MailLogEntry = { at: new Date().toISOString(), kind: "reminder", subject, ...(sms ? { sms } : {}) };
      await store.updateGroupSignup(s.id, { mail_log: [...(s.mail_log ?? []), entry] }, plan.args.mentor).catch((e) => console.error(e));
    }
    return { subject };
  }
  // 진행 현황 보고: 보내는 순간의 현황으로 만든다
  const project = await store.getProject(job.project);
  const manager = project?.managers?.find((m) => teamKey(m.email) === teamKey(job.email));
  if (!project || !manager) return { cancel: "담당자나 멘토링이 없어져 보내지 않았습니다." };
  const to = q.to_email;
  const bookings = await store.listBookings(project.mentor);
  const report = buildReport(project, bookings, await store.listGroupSignups(project.mentor));
  const files = job.files?.length ? await reportFiles(project, bookings, { ids: job.files, manager, site }) : [];
  const asOf = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());
  const ok = await mailReport({ mentor: project.mentor, to, managerCall: managerCall(manager), asOf, note: job.note, url: `${site}${reportPath(project, manager)}`, report, files });
  return { subject: ok ? `[온에어플래닛] ${report.name} 멘토링 진행 현황 (${asOf} 기준)` : false };
}

/** 보낸 뒤 기록: 예약 메일 기록, 고객 기록 */
async function applyEffects(store: AnyStore, q: QueuedMail, subject: string) {
  for (const e of q.effects) {
    if (e.t === "booking-log") {
      const b = (await store.listBookings(q.mentor)).find((x) => x.id === e.id);
      if (!b) continue;
      const entry: MailLogEntry = { at: new Date().toISOString(), kind: e.kind, subject, ...(e.note ? { note: e.note } : {}) };
      await store.updateBooking(b.id, { mail_log: [...(b.mail_log ?? []), entry], ...(e.kind === "updated" ? { final_notified_at: new Date().toISOString() } : {}) });
    } else if (e.t === "contact-log") {
      // 못 읽었는데 빈 목록으로 보고 저장하면 그 고객의 기존 기록이 지워진다 → 던져서 기록만 남긴다
      const stored = await store.listContacts(q.mentor);
      const existing = stored.find((s) => s.email.toLowerCase() === e.email.toLowerCase()) ?? stored.find((s) => sameContact(s, e.email));
      const today = todayKST();
      await store.saveContact({
        id: existing?.id ?? e.id ?? randomUUID(),
        mentor: q.mentor,
        kind: e.kind,
        email: existing?.email ?? e.email.toLowerCase(),
        ...(existing ? {} : { org: e.org, person: e.person, title: e.title, phone: e.phone, item: e.item }),
        logs: [...(existing?.logs ?? []), { id: randomUUID(), at: today, text: e.text }].slice(-300),
        ...followUpPatch(existing, e.next),
      });
    }
  }
}

/** 앞으로 7일 안의 확정 멘토링(1:1, 세션형 그룹)에 전날 알림을 만든다. 만든 수 */
export async function makeReminders(store: AnyStore, only?: string): Promise<number> {
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const today = todayKST();
  const from = addDate(today, 1);
  const until = addDate(today, REMINDER_DAYS);
  let made = 0;
  for (const m of mentors) {
    if (only && m.slug !== only) continue;
    const settings = await store.getMailSettings(m.slug).catch(ifMissing(null));
    if (!settings?.reminder) continue;
    /** 알림 시각. 이미 지났으면: 그 전에 확정된 일정이고 시작까지 2시간 넘게 남았을 때만 지금 보낸다 */
    const when = (date: string, hour: number, minute: number, confirmedAt: number) => {
      const at = Date.parse(kstAt(addDate(date, -1), settings.reminder_hour));
      if (at > now) return new Date(at).toISOString();
      if (confirmedAt >= at) return null;
      if (Date.parse(kstAt(date, hour, minute)) - now < 2 * 3_600_000) return null;
      return nowIso;
    };
    const mentor = findMentor(m.slug);
    const bookings = await store.listBookings(m.slug);
    for (const b of bookings) {
      if (b.status !== "confirmed" || b.date < from || b.date > until) continue;
      const sendAt = when(b.date, b.hour, b.minute ?? 0, Date.parse(b.decided_at ?? b.created_at));
      if (!sendAt) continue;
      const ok = await store.enqueueMail({
        id: randomUUID(),
        mentor: m.slug,
        source: "reminder",
        label: `${b.org ? `${b.org} ` : ""}${b.name}`,
        to_email: b.email,
        subject: "멘토링 전날 알림",
        html: "",
        attachments: [],
        reply_to: mentor?.email ?? "",
        send_at: sendAt,
        effects: [],
        job: { t: "reminder-booking", id: b.id, date: b.date, hour: b.hour },
        dedupe: `reminder:b:${b.id}:${b.date}:${b.hour}`,
        batch: null,
      });
      if (ok) made++;
    }
    const projects = (await store.listProjects(m.slug)).filter((p) => p.status === "active" && p.group_mode === "session" && p.groups?.some((g) => g.date && g.date >= from && g.date <= until));
    if (!projects.length) continue;
    const signups = await store.listGroupSignups(m.slug);
    for (const p of projects) {
      for (const g of p.groups ?? []) {
        if (!g.date || g.date < from || g.date > until) continue;
        const [hh, mm] = (g.start || "09:00").split(":").map(Number);
        for (const s of signups) {
          if (s.project !== p.id || s.group_id !== g.id || s.status !== "confirmed") continue;
          const sendAt = when(g.date, hh || 0, mm || 0, Date.parse(s.created_at));
          if (!sendAt) continue;
          const ok = await store.enqueueMail({
            id: randomUUID(),
            mentor: m.slug,
            source: "reminder",
            label: `${s.company ? `${s.company} ` : ""}${s.name} · ${p.name} ${g.name}`,
            to_email: s.email,
            subject: "그룹 멘토링 전날 알림",
            html: "",
            attachments: [],
            reply_to: mentor?.email ?? "",
            send_at: sendAt,
            effects: [],
            job: { t: "reminder-group", signup: s.id, project: p.id, group: g.id, date: g.date, start: g.start ?? "" },
            dedupe: `reminder:g:${s.id}:${g.date}:${g.start ?? ""}`,
            batch: null,
          });
          if (ok) made++;
        }
      }
    }
  }
  return made;
}
