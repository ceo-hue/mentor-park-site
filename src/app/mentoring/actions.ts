"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getStore, SlotChangedError, SlotTakenError } from "@/lib/mentoring/store";
import { allowsMeetingMode, isMeetingMode, SCHEDULE_PASSWORD_MAX_LENGTH, SCHEDULE_PASSWORD_MIN_LENGTH, SLOT_HOURS, todayKST, safeMeetingLink } from "@/lib/mentoring/config";
import { mailDecision, mailNewRequest, mailReceived } from "@/lib/mentoring/mail";
import { canManageMentor, checkPassword, clearAdminCookie, clearMentorSession, managementAccess, setAdminCookie } from "@/lib/mentoring/auth";
import { checkSchedulePassword, hasScheduleAccess, hashSchedulePassword, mentorSheetPath, schedulePath, setScheduleAccessCookie } from "@/lib/mentoring/access";
import { findMentor } from "@/content/mentors";

export type FormState = { error?: string; ok?: boolean };

async function baseUrl() {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "onairplanet.com";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);

export async function unlockSchedule(_prev: FormState, form: FormData): Promise<FormState> {
  const mentor = findMentor(str(form, "mentor", 60));
  if (!mentor) return { error: "멘토를 다시 선택해 주세요." };
  const password = form.get("password");
  if (typeof password !== "string" || password.length < SCHEDULE_PASSWORD_MIN_LENGTH || password.length > SCHEDULE_PASSWORD_MAX_LENGTH) {
    return { error: "비밀번호가 맞지 않습니다." };
  }
  const passwordHash = await getStore()?.getSchedulePasswordHash(mentor.slug);
  if (!passwordHash) return { error: "멘토가 아직 일정 예약 비밀번호를 설정하지 않았습니다." };
  if (!(await checkSchedulePassword(password, passwordHash))) return { error: "비밀번호가 맞지 않습니다." };

  await setScheduleAccessCookie(mentor.slug, passwordHash);
  // 멘토 창(시트)에서 열었으면 그 시트로 돌아간다
  redirect(form.get("from") === "sheet" ? mentorSheetPath(mentor.slug, "schedule") : schedulePath(mentor.slug));
}

/** 멘티: 시간 칸을 골라 매칭 신청 */
export async function requestBooking(_prev: FormState, form: FormData): Promise<FormState> {
  const store = getStore();
  if (!store) return { error: "예약 시스템을 준비하고 있습니다. 잠시 후 다시 시도해 주세요." };
  if (str(form, "website")) return { error: "신청을 처리하지 못했습니다." }; // 자동 입력 방지

  const mentor = findMentor(str(form, "mentor", 60));
  if (!mentor) return { error: "멘토를 다시 선택해 주세요." };
  const passwordHash = await store.getSchedulePasswordHash(mentor.slug);
  if (!passwordHash || !(await hasScheduleAccess(mentor.slug, passwordHash))) {
    return { error: "일정 예약 페이지를 다시 열고 비밀번호를 입력해 주세요." };
  }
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
  if (!slot) return { error: "선택한 시간은 멘토 가능 시간이 아닙니다. 다른 시간을 골라 주세요." };
  const selectedMode = form.get("meeting_mode");
  const meetingMode = isMeetingMode(selectedMode) ? selectedMode : null;
  if ((selectedMode && !meetingMode) || !allowsMeetingMode(slot, meetingMode)) {
    return { error: "선택한 시간에 가능한 멘토링 방식을 선택해 주세요." };
  }

  let booking;
  try {
    booking = await store.createBooking({ mentor: mentor.slug, date, hour, name, org, email, phone, message, meeting_mode: meetingMode });
  } catch (e) {
    if (e instanceof SlotTakenError) return { error: "방금 다른 팀이 먼저 신청한 시간입니다. 다른 시간을 골라 주세요." };
    if (e instanceof SlotChangedError) return { error: "시간이나 진행 방식이 바뀌었습니다. 일정을 다시 열어 확인해 주세요." };
    console.error(e);
    return { error: "신청을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }

  const base = await baseUrl();
  await Promise.all([
    mailNewRequest(booking, `${base}/mentoring/admin?mentor=${mentor.slug}`),
    mailReceived(booking, `${base}/mentoring/request/${booking.token}`),
  ]);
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

export async function saveSchedulePassword(_prev: FormState, form: FormData): Promise<FormState> {
  const mentor = findMentor(str(form, "mentor", 60));
  if (!mentor) return { error: "멘토를 다시 선택해 주세요." };
  if (!(await canManageMentor(mentor.slug))) return { error: "이 멘토의 일정 예약 비밀번호를 변경할 권한이 없습니다." };
  const store = getStore();
  if (!store) return { error: "예약 저장소가 연결되지 않았습니다." };

  const password = form.get("password");
  if (typeof password !== "string" || !password.trim() || password.length < SCHEDULE_PASSWORD_MIN_LENGTH || password.length > SCHEDULE_PASSWORD_MAX_LENGTH) {
    return { error: `비밀번호를 ${SCHEDULE_PASSWORD_MIN_LENGTH}자 이상 ${SCHEDULE_PASSWORD_MAX_LENGTH}자 이하로 입력해 주세요.` };
  }
  try {
    await store.setSchedulePasswordHash(mentor.slug, await hashSchedulePassword(password));
  } catch (error) {
    console.error(error);
    return { error: "비밀번호를 저장하지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }
  revalidatePath("/mentoring/admin");
  revalidatePath("/mentoring/schedule");
  revalidatePath("/mentoring/mentors/[slug]", "page");
  return { ok: true };
}

/** 신청을 확정·거절·취소. 버튼마다 따로 연결한다(버튼 값은 서버로 전달되지 않는다) */
export async function confirmBooking(form: FormData) {
  await decide(form, "confirmed");
}
export async function declineBooking(form: FormData) {
  await decide(form, "declined");
}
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
  if (updated && (status === "confirmed" || status === "declined")) {
    await mailDecision(updated, `${await baseUrl()}/mentoring/request/${updated.token}`);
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

/** 확정된 예약의 장소·접속 링크·메모를 고친다 → 멘티에게 다시 알린다 */
export async function saveMeetingDetails(form: FormData) {
  const access = await managementAccess();
  if (!access) return;
  const store = getStore();
  if (!store) return;
  const updated = await store.updateBooking(
    str(form, "id", 60),
    { mentor_note: str(form, "note", 1000), ...meetingDetails(form) },
    access.role === "mentor" ? access.mentor.slug : undefined
  );
  if (updated?.status === "confirmed") await mailDecision(updated, `${await baseUrl()}/mentoring/request/${updated.token}`, true);
  revalidatePath("/mentoring/admin");
}

/** 멘토 가능 시간 칸 열기·닫기 */
export async function toggleSlot(form: FormData) {
  const store = getStore();
  if (!store) return;
  const mentor = findMentor(str(form, "mentor", 60));
  const date = str(form, "date", 10);
  const hour = Number(form.get("hour"));
  if (!mentor || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date < todayKST() || !SLOT_HOURS.includes(hour as (typeof SLOT_HOURS)[number])) return;
  if (!(await canManageMentor(mentor.slug))) return;
  await setHours(store, mentor.slug, date, [hour], form.get("open") === "1");
}

export async function toggleMeetingMode(form: FormData): Promise<FormState> {
  const mentor = findMentor(str(form, "mentor", 60));
  const date = str(form, "date", 10);
  const hour = Number(form.get("hour"));
  const mode = form.get("mode");
  const enabled = form.get("enabled");
  if (!mentor || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date < todayKST() || !SLOT_HOURS.some((h) => h === hour) || !isMeetingMode(mode) || (enabled !== "0" && enabled !== "1")) {
    return { error: "날짜, 시간, 멘토링 방식을 다시 확인해 주세요." };
  }
  if (!(await canManageMentor(mentor.slug))) return { error: "이 멘토의 예약을 관리할 권한이 없습니다." };
  const store = getStore();
  if (!store) return { error: "예약 저장소가 연결되지 않았습니다." };

  try {
    const bookings = await store.listBookings(mentor.slug);
    const busy = bookings.some((b) => b.date === date && b.hour === hour && (b.status === "requested" || b.status === "confirmed"));
    if (busy) return { error: "신청을 받았거나 확정된 시간의 방식은 바꿀 수 없습니다." };
    if (!(await store.setAvailabilityMode(mentor.slug, date, hour, mode, enabled === "1"))) {
      return { error: "시간이 닫혔거나 신청이 접수됐습니다. 일정을 다시 확인해 주세요." };
    }
  } catch {
    return { error: "멘토링 방식을 저장하지 못했습니다. 다시 시도해 주세요." };
  }

  revalidatePath("/mentoring/admin");
  revalidatePath("/mentoring/schedule");
  revalidatePath("/mentoring/mentors/[slug]", "page");
  return { ok: true };
}

async function setHours(store: NonNullable<ReturnType<typeof getStore>>, mentor: string, date: string, hours: readonly number[], open: boolean) {
  // 신청을 받았거나 확정된 시간은 닫기 대상에서 제외한다.
  const busy = open ? null : new Set(
    (await store.listBookings(mentor)).filter((b) => b.date === date && (b.status === "requested" || b.status === "confirmed")).map((b) => b.hour)
  );
  await store.setAvailability(mentor, date, busy ? hours.filter((hour) => !busy.has(hour)) : hours, open);
  revalidatePath("/mentoring/admin");
  revalidatePath("/mentoring/schedule");
  revalidatePath("/mentoring/mentors/[slug]", "page");
}

/** 하루 시간대 전체 열기·닫기 */
export async function toggleDay(form: FormData) {
  const store = getStore();
  if (!store) return;
  const mentor = findMentor(str(form, "mentor", 60));
  const date = str(form, "date", 10);
  if (!mentor || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date < todayKST()) return;
  if (!(await canManageMentor(mentor.slug))) return;
  await setHours(store, mentor.slug, date, SLOT_HOURS, form.get("open") === "1");
}
