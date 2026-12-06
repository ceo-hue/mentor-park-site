"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getStore, SlotChangedError, SlotTakenError } from "@/lib/mentoring/store";
import { availabilityKey, availabilitySettings, type AvailabilityChange, type AvailabilitySettings } from "@/lib/mentoring/availability";
import { allowsMeetingMode, isMeetingMode, SCHEDULE_PASSWORD_MAX_LENGTH, SCHEDULE_PASSWORD_MIN_LENGTH, SLOT_HOURS, todayKST, safeMeetingLink, MAX_PROPOSAL_OPTIONS, MAX_PROJECT_SESSIONS, teamKey, type Booking, type GroupMode, type MailLogEntry, type Project, type ProposalOption } from "@/lib/mentoring/config";
import { buildInvite, previewMail, mailDecision, mailEnabled, mailExtra, mailInvite, mailNewProposal, mailNewRequest, mailProposalDeclined, mailProposalReceived, mailReceived, maybeSchedule } from "@/lib/mentoring/mail";
import { parseSendAt, whenLabel } from "@/lib/mentoring/mailQueue";
import { randomUUID } from "node:crypto";
import QRCode from "qrcode";
import { DEFAULT_MAIL, MAIL_KINDS, type MailKind, type MailText, type MailTexts } from "@/lib/mentoring/mailText";
import { canManageMentor, checkPassword, clearAdminCookie, clearMentorSession, managementAccess, setAdminCookie } from "@/lib/mentoring/auth";
import { accessKey, checkSchedulePassword, hasScheduleAccess, hashSchedulePassword, mentorSheetPath, setScheduleAccessCookie } from "@/lib/mentoring/access";
import { findMentor } from "@/content/mentors";
import { readSheetPassword, sealSheetPassword } from "@/lib/mentoring/sheetPassword";

export type FormState = { error?: string; ok?: boolean };

async function baseUrl() {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "onairplanet.com";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);
type AnyStore = NonNullable<ReturnType<typeof getStore>>;

/**
 * 멘티에게 보낸 메일을 예약의 메일 기록에 더한다. 보내지 못했으면(subject가 false) 남기지 않는다.
 * 기록 열(mail_log)을 아직 만들지 않은 저장소에서는 실패해도 메일 흐름은 그대로 둔다.
 */
async function logMail(store: AnyStore, b: Booking, subject: string | false, kind: MailLogEntry["kind"], note?: string) {
  if (!subject) return;
  const entry: MailLogEntry = { at: new Date().toISOString(), kind, subject, ...(note ? { note } : {}) };
  try {
    await store.updateBooking(b.id, { mail_log: [...(b.mail_log ?? []), entry] });
  } catch (e) {
    console.error("[mentoring mail log]", e);
  }
}

/** 프로젝트 시트의 비밀번호 해시와 프로젝트. 일반 일정 시트는 멘토 전용이라 멘티가 열 수 없다 (hash null) */
async function sheetOf(store: AnyStore, mentor: string, projectId: string) {
  if (!projectId) return { project: null as Project | null, hash: null as string | null };
  const project = (await store.listProjects(mentor)).find((x) => x.id === projectId) ?? null;
  return { project, hash: project?.password_hash || null };
}

/** 이 팀(이메일)의 다음 회차. 이미 다 채웠으면 null */
async function nextSession(store: AnyStore, project: Project, email: string) {
  const used = (await store.listBookings(project.mentor)).filter(
    (b) => b.project === project.id && teamKey(b.email) === teamKey(email) && (b.status === "requested" || b.status === "confirmed")
  ).length;
  return used < project.sessions ? used + 1 : null;
}

/** 메일 문구를 가져올 프로젝트 (없으면 null) */
async function projectFor(store: AnyStore, mentor: string, id: string | null | undefined) {
  return id ? (await store.listProjects(mentor)).find((x) => x.id === id) ?? null : null;
}

const sheetPath = (mentor: string, project: Project | null) => mentorSheetPath(mentor, project ? `p-${project.id}` : "profile");
const revalidateMentoring = () => {
  revalidatePath("/mentoring/admin");
  revalidatePath("/mentoring/mentors/[slug]", "page");
};

export async function unlockSchedule(_prev: FormState, form: FormData): Promise<FormState> {
  const mentor = findMentor(str(form, "mentor", 60));
  if (!mentor) return { error: "멘토를 다시 선택해 주세요." };
  const password = form.get("password");
  if (typeof password !== "string" || password.length < SCHEDULE_PASSWORD_MIN_LENGTH || password.length > SCHEDULE_PASSWORD_MAX_LENGTH) {
    return { error: "비밀번호가 맞지 않습니다." };
  }
  const store = getStore();
  if (!store) return { error: "예약 시스템을 준비하고 있습니다." };
  const { project, hash: passwordHash } = await sheetOf(store, mentor.slug, str(form, "project", 40));
  if (!passwordHash) return { error: project ? "멘토가 아직 이 시트의 비밀번호를 설정하지 않았습니다." : "안내받은 프로젝트 링크로 접속해 주세요." };
  if (!(await checkSchedulePassword(password, passwordHash))) return { error: "비밀번호가 맞지 않습니다." };

  await setScheduleAccessCookie(accessKey(mentor.slug, project?.id), passwordHash);
  redirect(sheetPath(mentor.slug, project));
}

/** 멘티: 시간 칸을 골라 매칭 신청 */
export async function requestBooking(_prev: FormState, form: FormData): Promise<FormState> {
  const store = getStore();
  if (!store) return { error: "예약 시스템을 준비하고 있습니다. 잠시 후 다시 시도해 주세요." };
  if (str(form, "website")) return { error: "신청을 처리하지 못했습니다." }; // 자동 입력 방지

  const mentor = findMentor(str(form, "mentor", 60));
  if (!mentor) return { error: "멘토를 다시 선택해 주세요." };
  const { project, hash: passwordHash } = await sheetOf(store, mentor.slug, str(form, "project", 40));
  if (!passwordHash || !(await hasScheduleAccess(accessKey(mentor.slug, project?.id), passwordHash))) {
    return { error: "일정 예약 페이지를 다시 열고 비밀번호를 입력해 주세요." };
  }
  if (project?.status === "completed") return { error: "완료된 프로젝트입니다. 멘토에게 문의해 주세요." };
  const date = str(form, "date", 10);
  const hour = Number(form.get("hour"));
  const name = str(form, "name", 40);
  const org = str(form, "org", 80);
  const email = str(form, "email", 120);
  const phone = str(form, "phone", 30);
  const message = str(form, "message", 2000);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !SLOT_HOURS.includes(hour as (typeof SLOT_HOURS)[number])) return { error: "시간을 다시 선택해 주세요." };
  if (date < todayKST()) return { error: "지난 날짜는 신청할 수 없습니다." };
  if (!name || !org || !email || !phone) return { error: "이름, 소속, 이메일, 연락처를 모두 입력해 주세요." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "이메일 주소를 확인해 주세요." };
  if (form.get("consent") !== "on") return { error: "개인정보 수집·이용에 동의해 주세요." };

  const avail = await store.listAvailability(mentor.slug);
  const slot = avail.find((a) => a.date === date && a.hour === hour);
  if (!slot || (slot.project ?? null) !== (project?.id ?? null)) return { error: "선택한 시간은 멘토 가능 시간이 아닙니다. 다른 시간을 골라 주세요." };
  const sessionNo = project ? await nextSession(store, project, email) : null;
  if (project && !sessionNo) return { error: `이 프로젝트의 ${project.sessions}회차를 이미 모두 신청했습니다.` };
  const selectedMode = form.get("meeting_mode");
  const meetingMode = isMeetingMode(selectedMode) ? selectedMode : null;
  if ((selectedMode && !meetingMode) || !allowsMeetingMode(slot, meetingMode)) {
    return { error: "선택한 시간에 가능한 멘토링 방식을 선택해 주세요." };
  }

  // 멘토가 멘토 관리에 등록한 장소·링크를 신청에 붙인다 (확정 때 바꿀 수 있다)
  const defaults = await store.getMeetingDefaults(mentor.slug);
  let booking;
  try {
    booking = await store.createBooking({
      mentor: mentor.slug, date, hour, name, org, email, phone, message, meeting_mode: meetingMode,
      project: project?.id ?? null, session_no: sessionNo,
      meeting_place: meetingMode === "in_person" ? defaults.place : "",
      meeting_link: meetingMode === "remote" ? defaults.link : "",
    });
  } catch (e) {
    if (e instanceof SlotTakenError) return { error: "방금 다른 팀이 먼저 신청한 시간입니다. 다른 시간을 골라 주세요." };
    if (e instanceof SlotChangedError) return { error: "시간이나 진행 방식이 바뀌었습니다. 일정을 다시 열어 확인해 주세요." };
    console.error(e);
    return { error: "신청을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }

  const base = await baseUrl();
  const [, received] = await Promise.all([
    mailNewRequest(booking, `${base}/mentoring/admin?mentor=${mentor.slug}&booking=${booking.id}`),
    mailReceived(booking, `${base}/mentoring/request/${booking.token}`, project),
  ]);
  await logMail(store, booking, received, "received");
  revalidatePath("/mentoring/schedule");
  revalidatePath("/mentoring/mentors/[slug]", "page");
  redirect(`/mentoring/request/${booking.token}`);
}

/* ---------- 멘토 관리 ---------- */

export async function adminLogin(_prev: FormState, form: FormData): Promise<FormState> {
  if (!checkPassword(String(form.get("password") ?? ""))) return { error: "비밀번호가 맞지 않습니다." };
  await setAdminCookie();
  await clearMentorSession();
  redirect("/mentoring/admin");
}

export async function managementLogout() {
  await clearAdminCookie();
  await clearMentorSession();
  redirect("/mentoring/mentors");
}

/** 신청을 확정·거절·취소. 버튼마다 따로 연결한다(버튼 값은 서버로 전달되지 않는다) */
export async function confirmBooking(form: FormData) {
  await decide(form, "confirmed");
}
export async function declineBooking(form: FormData) {
  await decide(form, "declined");
}
/** 멘토 관리: 확정된 예약 취소 → 멘티에게 취소 안내 메일 */
export async function cancelBooking(form: FormData) {
  await decide(form, "cancelled");
}

async function decide(form: FormData, status: "confirmed" | "declined" | "cancelled") {
  const access = await managementAccess();
  if (!access) return;
  const store = getStore();
  if (!store) return;
  const id = str(form, "id", 60);
  const note = str(form, "note", 1000);
  const updated = await store.updateBooking(
    id,
    { status, mentor_note: note, ...meetingDetails(form), decided_at: new Date().toISOString() },
    access.role === "mentor" ? access.mentor.slug : undefined
  );
  if (updated) {
    const project = await projectFor(store, updated.mentor, updated.project);
    // 거절·취소면 버튼이 '다른 시간 고르기'이므로 신청 시트로 보낸다 (프로젝트가 없으면 신청 상태 페이지)
    const url = status !== "confirmed" && project
      ? `${await baseUrl()}${mentorSheetPath(updated.mentor, `p-${project.id}`)}`
      : `${await baseUrl()}/mentoring/request/${updated.token}`;
    await logMail(store, updated, await mailDecision(updated, url, false, project), status);
  }
  revalidatePath("/mentoring/admin");
  revalidatePath("/mentoring/schedule");
  revalidatePath("/mentoring/mentors/[slug]", "page");
}

/** 대면 장소와 비대면 접속 링크 (폼에 있는 값만) */
function meetingDetails(form: FormData) {
  const patch: { meeting_place?: string; meeting_link?: string } = {};
  if (form.has("place")) patch.meeting_place = str(form, "place", 300);
  if (form.has("link")) patch.meeting_link = safeMeetingLink(str(form, "link", 500));
  return patch;
}

/** 멘토 관리: 대면 장소와 비대면 접속 링크 등록 */
export async function saveMeetingDefaults(_prev: FormState, form: FormData): Promise<FormState> {
  const mentor = findMentor(str(form, "mentor", 60));
  if (!mentor) return { error: "멘토를 다시 선택해 주세요." };
  if (!(await canManageMentor(mentor.slug))) return { error: "이 멘토의 진행 정보를 바꿀 권한이 없습니다." };
  const store = getStore();
  if (!store) return { error: "예약 저장소가 연결되지 않았습니다." };
  const rawLink = str(form, "link", 500);
  const link = safeMeetingLink(rawLink);
  if (rawLink && !link) return { error: "접속 링크는 https://로 시작하는 주소로 입력해 주세요." };
  try {
    await store.setMeetingDefaults(mentor.slug, { place: str(form, "place", 300), link });
  } catch (error) {
    console.error(error);
    return { error: "진행 정보를 저장하지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }
  revalidatePath("/mentoring/admin");
  revalidatePath("/mentoring/mentors/[slug]", "page");
  return { ok: true };
}

export type NotifyState = FormState & { message?: string };

/** 확정된 예약의 장소·접속 링크·메모를 저장하고, 멘토가 일정을 최종 확인했다고 멘티에게 안내한다 (결과를 화면에 알려 준다) */
export async function saveMeetingDetails(_prev: NotifyState, form: FormData): Promise<NotifyState> {
  const access = await managementAccess();
  if (!access) return { error: "로그인이 풀렸습니다. 새로고침한 뒤 다시 로그인해 주세요." };
  const store = getStore();
  if (!store) return { error: "예약 저장소가 연결되지 않았습니다." };
  const details = meetingDetails(form);
  if (form.has("link") && str(form, "link", 500) && !details.meeting_link) return { error: "접속 링크는 https://로 시작하는 주소로 입력해 주세요." };
  let updated: Awaited<ReturnType<typeof store.updateBooking>>;
  try {
    updated = await store.updateBooking(str(form, "id", 60), { mentor_note: str(form, "note", 1000), ...details }, access.role === "mentor" ? access.mentor.slug : undefined);
  } catch (error) {
    console.error(error);
    return { error: "진행 정보를 저장하지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }
  if (!updated) return { error: "예약을 찾지 못했습니다. 새로고침해 주세요." };
  revalidatePath("/mentoring/admin");
  if (updated.status !== "confirmed") return { ok: true, message: "저장했습니다. 확정된 예약이 아니라 메일은 보내지 않았습니다." };
  if (!mailEnabled()) return { ok: true, message: "저장했습니다. 메일 발송 설정이 없어 메일은 보내지 않았습니다." };
  const sent = await mailDecision(updated, `${await baseUrl()}/mentoring/request/${updated.token}`, true, await projectFor(store, updated.mentor, updated.project));
  if (!sent) return { error: "저장은 했지만 메일을 보내지 못했습니다. 잠시 후 다시 눌러 주세요." };
  // 보낸 시각을 남겨 일정 탭에서 '안내 완료'로 보이게 한다 (기록 열이 없어도 이 표시는 남도록 따로 저장)
  await store.updateBooking(updated.id, { final_notified_at: new Date().toISOString() }, access.role === "mentor" ? access.mentor.slug : undefined).catch((e) => console.error(e));
  await logMail(store, updated, sent, "updated", updated.mentor_note || undefined);
  revalidatePath("/mentoring/admin");
  return { ok: true, message: `${updated.name} 대표님(${updated.email})께 일정 최종 확인 메일을 보냈습니다.` };
}

/** 멘토 관리: 메일 없이 '안내 완료'로 표시하거나 되돌린다 (따로 연락했거나, 기록 전에 이미 보낸 경우) */
export async function markFinalNotified(form: FormData) {
  const access = await managementAccess();
  const store = getStore();
  if (!access || !store) return;
  const done = form.get("done") === "1";
  await store.updateBooking(str(form, "id", 60), { final_notified_at: done ? new Date().toISOString() : null }, access.role === "mentor" ? access.mentor.slug : undefined);
  revalidatePath("/mentoring/admin");
}
/** 예약 관리 카드의 같은 폼 안에서 쓰는 버튼용 (버튼 값은 서버로 전달되지 않으므로 동작마다 따로 둔다) */
export async function markFinalNotifiedDone(form: FormData) {
  form.set("done", "1");
  await markFinalNotified(form);
}
export async function markFinalNotifiedUndo(form: FormData) {
  form.set("done", "0");
  await markFinalNotified(form);
}

/** 멘토 관리: 확정된 예약의 멘티에게 추가 안내 메일 (멘토가 쓴 제목·내용 + 예약 일정 카드). 보낸 메일은 기록에 남긴다 */
export async function sendExtraMail(_prev: NotifyState, form: FormData): Promise<NotifyState> {
  const access = await managementAccess();
  if (!access) return { error: "로그인이 풀렸습니다. 새로고침한 뒤 다시 로그인해 주세요." };
  const store = getStore();
  if (!store) return { error: "예약 저장소가 연결되지 않았습니다." };
  const id = str(form, "id", 60);
  const subject = str(form, "subject", 150).replace(/\s+/g, " ");
  const message = String(form.get("message") ?? "").trim().slice(0, 4000);
  if (!subject) return { error: "메일 제목을 적어 주세요." };
  if (!message) return { error: "보낼 내용을 적어 주세요." };
  const booking = (await store.listBookings(access.role === "mentor" ? access.mentor.slug : undefined)).find((b) => b.id === id);
  if (!booking) return { error: "예약을 찾지 못했습니다. 새로고침해 주세요." };
  if (booking.status !== "confirmed") return { error: "확정된 예약에만 추가 안내를 보낼 수 있습니다." };
  if (!mailEnabled()) return { error: "메일 발송 설정이 없어 보내지 못했습니다." };
  const when = parseSendAt(form.get("send_at"));
  if (when.error) return { error: when.error };
  const url = `${await baseUrl()}/mentoring/request/${booking.token}`;
  // 예약이면 보낼 때 기록을 남기고, 그사이 예약이 취소되면 보내지 않는다
  const sent = await maybeSchedule(
    when.at ? { mentor: booking.mentor, source: "extra", label: `${booking.org ? `${booking.org} ` : ""}${booking.name}`, sendAt: when.at, batch: randomUUID(), effects: [{ t: "booking-log", id: booking.id, kind: "extra", note: message, confirmed: true }] } : null,
    () => mailExtra(booking, subject, message, url)
  );
  if (!sent) return { error: when.at ? "예약하지 못했습니다. 잠시 후 다시 시도해 주세요." : "메일을 보내지 못했습니다. 잠시 후 다시 시도해 주세요." };
  revalidatePath("/mentoring/admin");
  if (when.at) return { ok: true, message: `${booking.name} 대표님께 ${whenLabel(when.at)}에 추가 안내 메일을 보내도록 예약했습니다.` };
  await logMail(store, booking, sent, "extra", message);
  return { ok: true, message: `${booking.name} 대표님(${booking.email})께 추가 안내 메일을 보냈습니다.` };
}

function isAvailabilitySettings(value: unknown): value is AvailabilitySettings | null {
  if (value === null) return true;
  if (typeof value !== "object" || Array.isArray(value)) return false;
  const { project, in_person, remote } = value as Record<string, unknown>;
  return (project === null || (typeof project === "string" && project.length > 0 && project.length <= 40))
    && typeof in_person === "boolean" && typeof remote === "boolean";
}

export async function saveAvailability(mentorSlug: string, changes: AvailabilityChange[]): Promise<FormState> {
  const mentor = findMentor(mentorSlug);
  if (!mentor || !(await canManageMentor(mentor.slug))) return { error: "이 멘토의 일정을 변경할 권한이 없습니다." };
  const store = getStore();
  if (!store) return { error: "예약 저장소가 연결되지 않았습니다." };
  if (!Array.isArray(changes) || changes.length === 0 || changes.length > 93 * SLOT_HOURS.length) {
    return { error: "저장할 시간을 다시 확인해 주세요." };
  }

  const today = todayKST();
  const keys = new Set<string>();
  const validated: AvailabilityChange[] = [];
  for (const change of changes) {
    if (!change || typeof change.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(change.date)
      || change.date < today || !SLOT_HOURS.some((hour) => hour === change.hour)
      || !isAvailabilitySettings(change.before) || !isAvailabilitySettings(change.after)) {
      return { error: "저장할 날짜와 시간을 다시 확인해 주세요." };
    }
    const date = new Date(change.date + "T00:00:00Z");
    const key = availabilityKey(change.date, change.hour);
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== change.date || keys.has(key)) {
      return { error: "저장할 날짜와 시간을 다시 확인해 주세요." };
    }
    keys.add(key);
    validated.push({
      date: change.date, hour: change.hour,
      before: availabilitySettings(change.before ?? undefined),
      after: availabilitySettings(change.after ?? undefined),
    });
  }

  try {
    await store.saveAvailability(mentor.slug, validated);
  } catch (error) {
    if (error instanceof SlotChangedError || error instanceof SlotTakenError) {
      revalidatePath("/mentoring/admin");
      return { error: "일정이 바뀌었거나 새 예약이 들어왔습니다. 변경 취소를 눌러 최신 일정을 확인한 뒤 다시 편성해 주세요." };
    }
    return { error: "시간 편성을 저장하지 못했습니다. 다시 시도해 주세요." };
  }
  revalidateMentoring();
  revalidatePath("/mentoring/schedule");
  return { ok: true };
}

/* ---------- 역제안 ---------- */

/** 멘티: 열린 시간이 맞지 않을 때 원하는 시간을 최대 3개 제안 */
export async function requestProposal(_prev: FormState, form: FormData): Promise<FormState> {
  const store = getStore();
  if (!store) return { error: "예약 시스템을 준비하고 있습니다. 잠시 후 다시 시도해 주세요." };
  if (str(form, "website")) return { error: "제안을 처리하지 못했습니다." };

  const mentor = findMentor(str(form, "mentor", 60));
  if (!mentor) return { error: "멘토를 다시 선택해 주세요." };
  const { project, hash: passwordHash } = await sheetOf(store, mentor.slug, str(form, "project", 40));
  if (!passwordHash || !(await hasScheduleAccess(accessKey(mentor.slug, project?.id), passwordHash))) {
    return { error: "멘토링 일정을 다시 열고 비밀번호를 입력해 주세요." };
  }
  if (project?.status === "completed") return { error: "완료된 프로젝트입니다. 멘토에게 문의해 주세요." };

  const today = todayKST();
  const options: ProposalOption[] = [];
  for (let i = 0; i < MAX_PROPOSAL_OPTIONS; i++) {
    const date = str(form, `date_${i}`, 10);
    const rawHour = str(form, `hour_${i}`, 2);
    if (!date && !rawHour) continue;
    const hour = Number(rawHour);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !rawHour || !SLOT_HOURS.some((h) => h === hour)) return { error: `${i + 1}번 후보의 날짜와 시간을 함께 골라 주세요.` };
    if (date < today) return { error: `${i + 1}번 후보는 지난 날짜입니다.` };
    if (options.some((o) => o.date === date && o.hour === hour)) continue;
    options.push({ date, hour });
  }
  if (!options.length) return { error: "원하는 날짜와 시간을 하나 이상 골라 주세요." };

  const name = str(form, "name", 40);
  const org = str(form, "org", 80);
  const email = str(form, "email", 120);
  const phone = str(form, "phone", 30);
  const message = str(form, "message", 2000);
  if (!name || !org || !email || !phone) return { error: "이름, 소속, 이메일, 연락처를 모두 입력해 주세요." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "이메일 주소를 확인해 주세요." };
  if (form.get("consent") !== "on") return { error: "개인정보 수집·이용에 동의해 주세요." };
  const rawMode = form.get("meeting_mode");
  const meetingMode = isMeetingMode(rawMode) ? rawMode : null;

  let proposal;
  try {
    proposal = await store.createProposal({ mentor: mentor.slug, project: project?.id ?? null, options, meeting_mode: meetingMode, name, org, email, phone, message });
  } catch (e) {
    console.error(e);
    return { error: "제안을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }
  const base = await baseUrl();
  await Promise.all([
    mailNewProposal(proposal, `${base}/mentoring/admin?mentor=${mentor.slug}&proposal=${proposal.id}`),
    mailProposalReceived(proposal, `${base}/mentoring/request/${proposal.token}`, project),
  ]);
  revalidatePath("/mentoring/admin");
  redirect(`/mentoring/request/${proposal.token}`);
}

/** 멘토: 제안된 후보 중 하나로 확정 → 그 시간을 열고 예약을 확정한다 */
export async function acceptProposal(form: FormData) {
  const access = await managementAccess();
  if (!access) return;
  const store = getStore();
  if (!store) return;
  const scope = access.role === "mentor" ? access.mentor.slug : undefined;
  const proposal = (await store.listProposals(scope)).find((x) => x.id === str(form, "id", 60));
  const option = proposal?.options[Number(form.get("choice"))];
  if (!proposal || proposal.status !== "requested" || !option) return;
  const { mentor } = proposal;

  const project = proposal.project ? (await store.listProjects(mentor)).find((x) => x.id === proposal.project) ?? null : null;
  const sessionNo = project ? await nextSession(store, project, proposal.email) : null;
  if (project && !sessionNo) return;

  try {
    const existing = (await store.listAvailability(mentor)).find((a) => a.date === option.date && a.hour === option.hour);
    if (existing && (existing.project ?? null) !== (project?.id ?? null)) throw new Error("hour belongs to another sheet");
    await store.setAvailability(mentor, option.date, [option.hour], true, project?.id ?? null);
    if (proposal.meeting_mode) await store.setAvailabilityMode(mentor, option.date, option.hour, proposal.meeting_mode, true);
    const defaults = await store.getMeetingDefaults(mentor);
    const created = await store.createBooking({
      mentor, date: option.date, hour: option.hour, meeting_mode: proposal.meeting_mode,
      name: proposal.name, org: proposal.org, email: proposal.email, phone: proposal.phone, message: proposal.message,
      project: project?.id ?? null, session_no: sessionNo,
      meeting_place: proposal.meeting_mode === "in_person" ? defaults.place : "",
      meeting_link: proposal.meeting_mode === "remote" ? defaults.link : "",
    });
    const booking = await store.updateBooking(created.id, { status: "confirmed", mentor_note: str(form, "note", 1000), decided_at: new Date().toISOString() }, mentor);
    await store.updateProposal(proposal.id, { status: "accepted", booking_token: created.token, mentor_note: str(form, "note", 1000), decided_at: new Date().toISOString() }, mentor);
    if (booking) await logMail(store, booking, await mailDecision(booking, `${await baseUrl()}/mentoring/request/${booking.token}`, false, project), "confirmed");
  } catch (e) {
    // 그 사이 다른 신청이 들어왔거나 방식이 맞지 않으면 제안을 그대로 둔다
    console.error("[mentoring proposal accept]", e);
  }
  revalidatePath("/mentoring/admin");
  revalidatePath("/mentoring/mentors/[slug]", "page");
}

/** 멘토: 역제안 거절 */
export async function declineProposal(form: FormData) {
  const access = await managementAccess();
  if (!access) return;
  const store = getStore();
  if (!store) return;
  const updated = await store.updateProposal(
    str(form, "id", 60),
    { status: "declined", mentor_note: str(form, "note", 1000), decided_at: new Date().toISOString() },
    access.role === "mentor" ? access.mentor.slug : undefined
  );
  if (updated) await mailProposalDeclined(updated, `${await baseUrl()}/mentoring/request/${updated.token}`, await projectFor(store, updated.mentor, updated.project));
  revalidatePath("/mentoring/admin");
}

/* ---------- 프로젝트 ---------- */

/** 멘토 관리: 새 프로젝트 (이름, 팀당 회차, 시트 비밀번호) */
export async function createProject(_prev: FormState, form: FormData): Promise<FormState> {
  const mentor = findMentor(str(form, "mentor", 60));
  if (!mentor) return { error: "멘토를 다시 선택해 주세요." };
  if (!(await canManageMentor(mentor.slug))) return { error: "이 멘토의 프로젝트를 만들 권한이 없습니다." };
  const store = getStore();
  if (!store) return { error: "예약 저장소가 연결되지 않았습니다." };
  const name = str(form, "name", 60);
  // 운영 방식: one = 1:1 회차 예약, group = 그룹 멘토링, both = 둘 다
  const method = str(form, "method", 10) || "one";
  const oneOnOne = method !== "group";
  const groupMode: GroupMode | null = method === "one" ? null : str(form, "group_mode", 10) === "session" ? "session" : "team";
  const sessions = oneOnOne ? Number(form.get("sessions")) : 1;
  const password = String(form.get("password") ?? "");
  if (!name) return { error: "프로젝트 이름을 입력해 주세요." };
  if (!Number.isInteger(sessions) || sessions < 1 || sessions > MAX_PROJECT_SESSIONS) return { error: `팀당 회차는 1~${MAX_PROJECT_SESSIONS}회로 정해 주세요.` };
  // 그룹은 그룹 A 하나로 시작한다 (정원은 프로젝트 설정 → 그룹에서 바꾼다)
  const groupFields = groupMode
    ? { one_on_one: oneOnOne, group_mode: groupMode, groups: [{ id: `g${Date.now().toString(36)}`, name: "그룹 A", capacity: 10, mentors: [] }], group_pick: 1 }
    : {};
  if (password.length < SCHEDULE_PASSWORD_MIN_LENGTH || password.length > SCHEDULE_PASSWORD_MAX_LENGTH) {
    return { error: `시트 비밀번호를 ${SCHEDULE_PASSWORD_MIN_LENGTH}자 이상으로 정해 주세요.` };
  }
  try {
    const count = (await store.listProjects(mentor.slug)).length;
    await store.createProject({ mentor: mentor.slug, name, sessions, color: count, password_hash: await hashSchedulePassword(password), mail_password: sealSheetPassword(password, true), ...groupFields });
  } catch (e) {
    console.error(e);
    return { error: groupMode ? "프로젝트를 만들지 못했습니다. 그룹 멘토링은 Supabase에서 mentor_group_mentoring.sql을 먼저 실행해야 합니다." : "프로젝트를 만들지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }
  revalidateMentoring();
  return { ok: true };
}

/** 멘토 관리: 프로젝트 완료 / 다시 진행 */
export async function setProjectStatus(form: FormData) {
  const access = await managementAccess();
  const store = getStore();
  if (!access || !store) return;
  const done = form.get("status") === "completed";
  await store.updateProject(
    str(form, "id", 40),
    { status: done ? "completed" : "active", completed_at: done ? new Date().toISOString() : null },
    access.role === "mentor" ? access.mentor.slug : undefined
  );
  revalidateMentoring();
}

/** 멘토 관리: 프로젝트 시트 비밀번호 변경 */
export async function resetProjectPassword(_prev: FormState, form: FormData): Promise<FormState> {
  const access = await managementAccess();
  const store = getStore();
  if (!access || !store) return { error: "권한이 없습니다." };
  const password = String(form.get("password") ?? "");
  if (password.length < SCHEDULE_PASSWORD_MIN_LENGTH || password.length > SCHEDULE_PASSWORD_MAX_LENGTH) {
    return { error: `${SCHEDULE_PASSWORD_MIN_LENGTH}자 이상으로 입력해 주세요.` };
  }
  const inMail = form.get("in_mail") === "on";
  const updated = await store.updateProject(
    str(form, "id", 40),
    { password_hash: await hashSchedulePassword(password), mail_password: sealSheetPassword(password, inMail) },
    access.role === "mentor" ? access.mentor.slug : undefined
  );
  if (!updated) return { error: "프로젝트를 찾지 못했습니다." };
  revalidateMentoring();
  return { ok: true };
}

/** 멘토 관리: 안내 메일에 시트 비밀번호를 넣을지 (비밀번호는 그대로) */
export async function setPasswordInMail(id: string, inMail: boolean): Promise<FormState> {
  const access = await managementAccess();
  const store = getStore();
  if (!access || !store || typeof inMail !== "boolean") return { error: "권한이 없습니다." };
  const scope = access.role === "mentor" ? access.mentor.slug : undefined;
  const project = (await store.listProjects(scope)).find((x) => x.id === String(id).slice(0, 40));
  if (!project) return { error: "프로젝트를 찾지 못했습니다." };
  const { password } = readSheetPassword(project);
  if (!password) return { error: "먼저 비밀번호를 입력해 저장해 주세요." };
  await store.updateProject(project.id, { mail_password: sealSheetPassword(password, inMail) }, scope);
  revalidateMentoring();
  return { ok: true };
}

/** 안내 메일에 넣을 시트 비밀번호. 메일에 넣지 않기로 했거나 지금 비밀번호와 다르면 빈칸 */
async function mailPasswordOf(project: Project) {
  const { password, inMail } = readSheetPassword(project);
  return password && inMail && (await checkSchedulePassword(password, project.password_hash)) ? password : "";
}

/** 멘토 관리: 회차 진행 완료 체크 / 해제 */
export async function markSession(form: FormData) {
  const access = await managementAccess();
  const store = getStore();
  if (!access || !store) return;
  await store.updateBooking(str(form, "id", 60), { session_done: form.get("done") === "1" }, access.role === "mentor" ? access.mentor.slug : undefined);
  revalidateMentoring();
}

/* ---------- 참가자 명단 프로젝트: 이름을 골라 바로 신청 ---------- */

export type RosterState = { error?: string; booked?: { no: number; date: string; hour: number; token: string }[] };

/** 멘티: 명단에서 본인 이름을 고르고 회차별 시간을 골라 신청 → 즉시 확정 */
export async function rosterBook(_prev: RosterState, form: FormData): Promise<RosterState> {
  const store = getStore();
  if (!store) return { error: "예약 시스템을 준비하고 있습니다. 잠시 후 다시 시도해 주세요." };
  const mentor = findMentor(str(form, "mentor", 60));
  if (!mentor) return { error: "멘토를 다시 선택해 주세요." };
  const { project, hash } = await sheetOf(store, mentor.slug, str(form, "project", 40));
  if (!project?.roster?.length || !project.plan?.length) return { error: "신청 페이지를 다시 열어 주세요." };
  if (!hash || !(await hasScheduleAccess(accessKey(mentor.slug, project.id), hash))) return { error: "페이지를 다시 열고 비밀번호를 입력해 주세요." };
  if (project.status === "completed") return { error: "완료된 프로그램입니다." };

  const person = project.roster[Number(form.get("person"))];
  if (!person) return { error: "본인 이름을 선택해 주세요." };
  if (form.get("consent") !== "on") return { error: "개인정보 이용에 동의해 주세요." };

  const picks = project.plan
    .map((plan) => ({ plan, raw: str(form, `slot_${plan.no}`, 20) }))
    .filter((x) => x.raw)
    .map(({ plan, raw }) => {
      const [date, hour] = raw.split("|");
      return { plan, date, hour: Number(hour) };
    });
  if (!picks.length) return { error: "신청할 시간을 하나 이상 골라 주세요." };

  const [avail, bookings, defaults] = await Promise.all([
    store.listAvailability(mentor.slug),
    store.listBookings(mentor.slug),
    store.getMeetingDefaults(mentor.slug),
  ]);
  const mine = bookings.filter((b) => b.project === project.id && teamKey(b.email) === teamKey(person.email) && (b.status === "requested" || b.status === "confirmed"));
  const today = todayKST();
  for (const { plan, date, hour } of picks) {
    if (mine.some((b) => b.session_no === plan.no)) return { error: `${plan.no}회차는 이미 신청되어 있습니다.` };
    const slot = avail.find((a) => a.date === date && a.hour === hour && a.project === project.id);
    const fits = slot && slot[plan.mode] && (!plan.from || date >= plan.from) && (!plan.until || date <= plan.until) && date >= today;
    if (!fits) return { error: `${plan.no}회차 시간을 다시 골라 주세요.` };
  }

  const booked: NonNullable<RosterState["booked"]> = [];
  for (const { plan, date, hour } of picks) {
    try {
      const created = await store.createBooking({
        mentor: mentor.slug, date, hour, meeting_mode: plan.mode,
        name: person.name, org: person.company || person.item || project.name, email: person.email, phone: person.phone,
        message: `${project.name} ${plan.no}회차 · ${plan.title}`,
        project: project.id, session_no: plan.no,
        meeting_place: plan.mode === "in_person" ? defaults.place : "",
        meeting_link: plan.mode === "remote" ? defaults.link : "",
      });
      const done = project.instant
        ? await store.updateBooking(created.id, { status: "confirmed", decided_at: new Date().toISOString() }, mentor.slug)
        : created;
      if (done) {
        booked.push({ no: plan.no, date, hour, token: done.token });
        const url = `${await baseUrl()}/mentoring/request/${done.token}`;
        await logMail(store, done, await (project.instant ? mailDecision(done, url, false, project) : mailReceived(done, url, project)), project.instant ? "confirmed" : "received");
      }
    } catch (e) {
      revalidateMentoring();
      if (e instanceof SlotTakenError) return { error: `${plan.no}회차로 고른 시간은 방금 다른 분이 신청했습니다. 다른 시간을 골라 주세요.`, booked };
      console.error(e);
      return { error: "신청을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.", booked };
    }
  }
  revalidateMentoring();
  return { booked };
}

/* ---------- 초대 메일 ---------- */

export type InviteState = { error?: string; sent?: string[]; failed?: string[]; test?: boolean; scheduled?: string };

/** 멘토 관리: 명단 참가자에게 신청 안내 메일 (링크·QR·비밀번호). test면 멘토 본인에게 한 통만 */
export async function sendInvites(_prev: InviteState, form: FormData): Promise<InviteState> {
  const access = await managementAccess();
  const store = getStore();
  if (!access || !store) return { error: "권한이 없습니다. 다시 로그인해 주세요." };
  if (!mailEnabled()) return { error: "메일 발송이 아직 설정되지 않았습니다. 'Gmail로 쓰기'를 이용하거나 Gmail 앱 비밀번호를 등록해 주세요." };

  const scope = access.role === "mentor" ? access.mentor.slug : undefined;
  const project = (await store.listProjects(scope)).find((x) => x.id === str(form, "project", 40));
  if (!project?.roster?.length) return { error: "프로젝트를 찾지 못했습니다." };
  const mentor = findMentor(project.mentor);
  if (!mentor) return { error: "멘토를 찾지 못했습니다." };

  const password = await mailPasswordOf(project);

  const picked = form.getAll("to").map(Number).filter((i) => project.roster![i]);
  if (!picked.length) return { error: "받을 사람을 한 명 이상 골라 주세요." };
  const test = form.get("test") === "1";
  const when = test ? { at: null } : parseSendAt(form.get("send_at"));
  if (when.error) return { error: when.error };
  const batch = randomUUID();

  const url = `${await baseUrl()}${mentorSheetPath(mentor.slug, `p-${project.id}`)}`;
  const qr = await QRCode.toBuffer(url, { width: 480, margin: 2, color: { dark: "#0a0f1c", light: "#ffffff" } });
  const md = (d: string) => `${Number(d.slice(5, 7))}. ${Number(d.slice(8))}.`;
  const plan = [...(project.plan ?? [])].sort((a, b) => a.no - b.no);
  const sessions = plan.length
    ? plan.map((p) => ({
        no: p.no,
        mode: p.mode,
        title: p.title,
        period: p.from && p.until ? (p.from === p.until ? md(p.from) : `${md(p.from)} ~ ${md(p.until)}`) : p.until ? `${md(p.until)}까지` : p.from ? `${md(p.from)}부터` : "",
      }))
    : Array.from({ length: project.sessions }, (_, i) => ({ no: i + 1, mode: "in_person" as const, title: "1:1 멘토링", period: "" }));

  const targets = test ? [{ ...project.roster[picked[0]], email: mentor.email }] : picked.map((i) => project.roster![i]);
  const sent: string[] = [];
  const failed: string[] = [];
  for (const r of targets) {
    const hold = when.at ? { mentor: mentor.slug, source: "invite" as const, label: `${r.name} · ${project.name}`, sendAt: when.at, batch } : null;
    const ok = await maybeSchedule(hold, () => mailInvite({
      mentor: mentor.slug,
      to: r.email,
      name: r.name,
      org: r.item,
      projectName: project.name,
      intro: project.intro ?? "",
      mail: project.mail,
      sessions,
      url,
      password,
      qr,
      instant: project.instant !== false,
    }));
    (ok ? sent : failed).push(test ? `${r.name}(테스트 → ${mentor.email})` : r.name);
  }
  if (when.at) revalidatePath("/mentoring/admin");
  return { sent, failed, test, ...(when.at ? { scheduled: whenLabel(when.at) } : {}) };
}

/** 멘토 관리: 초대 메일 미리보기 (보내지 않음) */
export async function previewInvite(_prev: { html?: string; error?: string }, form: FormData): Promise<{ html?: string; subject?: string; error?: string }> {
  const access = await managementAccess();
  const store = getStore();
  if (!access || !store) return { error: "권한이 없습니다. 다시 로그인해 주세요." };
  const scope = access.role === "mentor" ? access.mentor.slug : undefined;
  const project = (await store.listProjects(scope)).find((x) => x.id === str(form, "project", 40));
  const mentor = project && findMentor(project.mentor);
  if (!project?.roster?.length || !mentor) return { error: "프로젝트를 찾지 못했습니다." };
  const person = project.roster[Number(form.getAll("to")[0] ?? 0)] ?? project.roster[0];
  const url = `${await baseUrl()}${mentorSheetPath(mentor.slug, `p-${project.id}`)}`;
  const qr = await QRCode.toBuffer(url, { width: 480, margin: 2, color: { dark: "#0a0f1c", light: "#ffffff" } });
  const md = (d: string) => `${Number(d.slice(5, 7))}. ${Number(d.slice(8))}.`;
  const plan = [...(project.plan ?? [])].sort((a, b) => a.no - b.no);
  const mail = buildInvite({
    mentor: mentor.slug,
    to: person.email,
    name: person.name,
    projectName: project.name,
    intro: project.intro ?? "",
    sessions: plan.map((p) => ({
      no: p.no,
      mode: p.mode,
      title: p.title,
      period: p.from && p.until ? (p.from === p.until ? md(p.from) : `${md(p.from)} ~ ${md(p.until)}`) : p.until ? `${md(p.until)}까지` : p.from ? `${md(p.from)}부터` : "",
    })),
    url,
    password: await mailPasswordOf(project),
    qr,
    instant: project.instant !== false,
  });
  return { subject: mail.subject, html: mail.html.replace("cid:signup-qr", `data:image/png;base64,${qr.toString("base64")}`) };
}

/* ---------- 프로젝트 정보·메일 문구 (멘토 관리) ---------- */

async function managedProject(id: string) {
  const access = await managementAccess();
  const store = getStore();
  if (!access || !store) return null;
  const scope = access.role === "mentor" ? access.mentor.slug : undefined;
  const project = (await store.listProjects(scope)).find((x) => x.id === id);
  return project ? { store, project, scope } : null;
}

/** 멘토 관리: 프로젝트 이름·소개·회차 계획·즉시 확정 저장 (신청 페이지와 메일에 그대로 쓰인다) */
export async function saveProjectInfo(_prev: FormState, form: FormData): Promise<FormState> {
  const found = await managedProject(str(form, "id", 40));
  if (!found) return { error: "권한이 없거나 프로젝트를 찾지 못했습니다." };
  const { store, project, scope } = found;
  const name = str(form, "name", 60);
  if (!name) return { error: "프로젝트 이름을 입력해 주세요." };
  const intro = String(form.get("intro") ?? "").trim().slice(0, 2000);
  const plan = [];
  for (let no = 1; no <= project.sessions; no++) {
    const title = str(form, `title_${no}`, 120);
    const mode = form.get(`mode_${no}`);
    const from = str(form, `from_${no}`, 10);
    const until = str(form, `until_${no}`, 10);
    if (!title) continue;
    if (!isMeetingMode(mode)) return { error: `${no}회차 방식을 골라 주세요.` };
    if ((from && !/^\d{4}-\d{2}-\d{2}$/.test(from)) || (until && !/^\d{4}-\d{2}-\d{2}$/.test(until))) return { error: `${no}회차 기간을 다시 확인해 주세요.` };
    if (from && until && from > until) return { error: `${no}회차 시작일이 끝나는 날보다 늦습니다.` };
    plan.push({ no, title, mode, ...(from ? { from } : {}), ...(until ? { until } : {}) });
  }
  // 그룹 멘토링만 하는 프로젝트는 회차 계획 칸이 없다: 저장된 계획은 그대로 둔다
  const oneOnOne = project.one_on_one !== false;
  await store.updateProject(project.id, oneOnOne ? { name, intro, plan: plan.length ? plan : null, instant: form.get("instant") === "on" } : { name, intro }, scope);
  revalidateMentoring();
  return { ok: true };
}

const MAIL_FIELDS: (keyof MailText)[] = ["subject", "title", "sub", "greeting", "body"];
const isMailKind = (v: unknown): v is MailKind => MAIL_KINDS.some((k) => k.kind === v);

/** 멘토 관리: 메일 종류별 문구 저장 (기본 문구와 같은 칸은 저장하지 않는다) */
export async function saveMailText(_prev: FormState, form: FormData): Promise<FormState> {
  const found = await managedProject(str(form, "id", 40));
  if (!found) return { error: "권한이 없거나 프로젝트를 찾지 못했습니다." };
  const kind = form.get("kind");
  if (!isMailKind(kind)) return { error: "메일 종류를 다시 골라 주세요." };
  const { store, project, scope } = found;
  const next: Partial<MailText> = {};
  for (const f of MAIL_FIELDS) {
    const v = String(form.get(f) ?? "").replace(/\r\n/g, "\n").slice(0, f === "body" ? 3000 : 200);
    if (form.get("reset") !== "1" && v.trim() !== DEFAULT_MAIL[kind][f]) next[f] = v;
  }
  const mail: MailTexts = { ...(project.mail ?? {}) };
  if (Object.keys(next).length) mail[kind] = next;
  else delete mail[kind];
  await store.updateProject(project.id, { mail }, scope);
  revalidateMentoring();
  return { ok: true };
}

/** 멘토 관리: 저장 전 문구로 메일 미리보기 */
export async function previewMailText(_prev: { html?: string; subject?: string; error?: string }, form: FormData): Promise<{ html?: string; subject?: string; error?: string }> {
  const found = await managedProject(str(form, "id", 40));
  if (!found) return { error: "권한이 없거나 프로젝트를 찾지 못했습니다." };
  const kind = form.get("kind");
  if (!isMailKind(kind)) return { error: "메일 종류를 다시 골라 주세요." };
  const { project } = found;
  const draft: Partial<MailText> = {};
  for (const f of MAIL_FIELDS) draft[f] = String(form.get(f) ?? "");
  const md = (d: string) => `${Number(d.slice(5, 7))}. ${Number(d.slice(8))}.`;
  const plan = [...(project.plan ?? [])].sort((a, b) => a.no - b.no).map((p) => ({
    no: p.no,
    mode: p.mode,
    title: p.title,
    period: p.from && p.until ? (p.from === p.until ? md(p.from) : `${md(p.from)} ~ ${md(p.until)}`) : p.until ? `${md(p.until)}까지` : p.from ? `${md(p.from)}부터` : "",
  }));
  const sample = project.roster?.[0] ? { name: project.roster[0].name, org: project.roster[0].item ?? "" } : { name: "홍길동", org: "온에어팀" };
  const qr = await QRCode.toDataURL(`${await baseUrl()}${mentorSheetPath(project.mentor, `p-${project.id}`)}`, { width: 260, margin: 2 });
  const mail = previewMail(kind, { mentor: project.mentor, name: project.name, intro: project.intro ?? "", mail: { ...(project.mail ?? {}), [kind]: draft }, plan }, sample, qr);
  return { subject: mail.subject, html: mail.html };
}

/** 멘토 관리: 참가자 명단 저장 (신청한 사람의 이메일은 바꾸거나 뺄 수 없다: 회차 기록이 이메일로 이어지기 때문) */
export async function saveRoster(_prev: FormState, form: FormData): Promise<FormState> {
  const found = await managedProject(str(form, "id", 40));
  if (!found) return { error: "권한이 없거나 프로젝트를 찾지 못했습니다." };
  const { store, project, scope } = found;
  const names = form.getAll("name").map((v) => String(v).trim().slice(0, 40));
  const emails = form.getAll("email").map((v) => String(v).trim().slice(0, 120));
  const phones = form.getAll("phone").map((v) => String(v).trim().slice(0, 30));
  const items = form.getAll("item").map((v) => String(v).trim().slice(0, 120));
  const companies = form.getAll("company").map((v) => String(v).trim().slice(0, 120));
  const roster = [];
  const seen = new Set<string>();
  for (let i = 0; i < names.length; i++) {
    if (!names[i] && !emails[i]) continue;
    if (!names[i] || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emails[i])) return { error: `${i + 1}번째 줄의 이름과 이메일을 확인해 주세요.` };
    const key = teamKey(emails[i]);
    if (seen.has(key)) return { error: `${emails[i]} 이메일이 두 번 들어 있습니다.` };
    seen.add(key);
    roster.push({ name: names[i], email: emails[i], phone: phones[i] ?? "", ...(companies[i] ? { company: companies[i] } : {}), ...(items[i] ? { item: items[i] } : {}) });
  }
  if (roster.length > 200) return { error: "명단은 200명까지 넣을 수 있습니다." };
  const booked = new Set(
    (await store.listBookings(project.mentor)).filter((b) => b.project === project.id && (b.status === "requested" || b.status === "confirmed")).map((b) => teamKey(b.email))
  );
  const missing = (project.roster ?? []).filter((r) => booked.has(teamKey(r.email)) && !seen.has(teamKey(r.email)));
  if (missing.length) return { error: `이미 신청한 ${missing.map((r) => r.name).join(", ")} 대표님은 명단에서 빼거나 이메일을 바꿀 수 없습니다. 먼저 신청을 취소해 주세요.` };
  await store.updateProject(project.id, { roster: roster.length ? roster : null }, scope);
  revalidateMentoring();
  return { ok: true };
}
