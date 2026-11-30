"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getStore, SlotTakenError } from "@/lib/mentoring/store";
import { SLOT_HOURS, todayKST } from "@/lib/mentoring/config";
import { mailDecision, mailNewRequest, mailReceived } from "@/lib/mentoring/mail";
import { checkPassword, clearAdminCookie, isAdmin, setAdminCookie } from "@/lib/mentoring/auth";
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

/** 멘티: 시간 칸을 골라 매칭 신청 */
export async function requestBooking(_prev: FormState, form: FormData): Promise<FormState> {
  const store = getStore();
  if (!store) return { error: "예약 시스템을 준비하고 있습니다. 잠시 후 다시 시도해 주세요." };
  if (str(form, "website")) return { error: "신청을 처리하지 못했습니다." }; // 자동 입력 방지

  const mentor = findMentor(str(form, "mentor", 60));
  if (!mentor) return { error: "멘토를 다시 선택해 주세요." };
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
  if (!avail.some((a) => a.date === date && a.hour === hour)) return { error: "선택한 시간은 멘토 가능 시간이 아닙니다. 다른 시간을 골라 주세요." };

  let booking;
  try {
    booking = await store.createBooking({ mentor: mentor.slug, date, hour, name, org, email, phone, message });
  } catch (e) {
    if (e instanceof SlotTakenError) return { error: "방금 다른 팀이 먼저 신청한 시간입니다. 다른 시간을 골라 주세요." };
    console.error(e);
    return { error: "신청을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }

  const base = await baseUrl();
  await Promise.all([
    mailNewRequest(booking, `${base}/mentoring/admin?mentor=${mentor.slug}`),
    mailReceived(booking, `${base}/mentoring/request/${booking.token}`),
  ]);
  revalidatePath("/mentoring/schedule");
  redirect(`/mentoring/request/${booking.token}`);
}

/* ---------- 멘토 관리 ---------- */

export async function adminLogin(_prev: FormState, form: FormData): Promise<FormState> {
  if (!checkPassword(String(form.get("password") ?? ""))) return { error: "비밀번호가 맞지 않습니다." };
  await setAdminCookie();
  redirect("/mentoring/admin");
}

export async function adminLogout() {
  await clearAdminCookie();
  redirect("/mentoring/admin");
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
  if (!(await isAdmin())) return;
  const store = getStore();
  if (!store) return;
  const id = str(form, "id", 60);
  const note = str(form, "note", 1000);
  const updated = await store.updateBooking(id, { status, mentor_note: note, decided_at: new Date().toISOString() });
  if (updated && (status === "confirmed" || status === "declined")) {
    await mailDecision(updated, `${await baseUrl()}/mentoring/request/${updated.token}`);
  }
  revalidatePath("/mentoring/admin");
  revalidatePath("/mentoring/schedule");
}

/** 멘토 가능 시간 칸 열기·닫기 */
export async function toggleSlot(form: FormData) {
  if (!(await isAdmin())) return;
  const store = getStore();
  if (!store) return;
  const mentor = findMentor(str(form, "mentor", 60));
  const date = str(form, "date", 10);
  const hour = Number(form.get("hour"));
  if (!mentor || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !SLOT_HOURS.includes(hour as (typeof SLOT_HOURS)[number])) return;
  await store.setAvailability(mentor.slug, date, hour, form.get("open") === "1");
  revalidatePath("/mentoring/admin");
  revalidatePath("/mentoring/schedule");
}

/** 하루 전체(14~18시) 열기·닫기 */
export async function toggleDay(form: FormData) {
  if (!(await isAdmin())) return;
  const store = getStore();
  if (!store) return;
  const mentor = findMentor(str(form, "mentor", 60));
  const date = str(form, "date", 10);
  if (!mentor || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
  const open = form.get("open") === "1";
  // 닫을 때 신청·확정된 칸은 그대로 둔다
  const busy = new Set(
    (await store.listBookings(mentor.slug)).filter((b) => b.date === date && (b.status === "requested" || b.status === "confirmed")).map((b) => b.hour)
  );
  for (const h of SLOT_HOURS) if (open || !busy.has(h)) await store.setAvailability(mentor.slug, date, h, open);
  revalidatePath("/mentoring/admin");
  revalidatePath("/mentoring/schedule");
}
