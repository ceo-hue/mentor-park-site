"use server";

import { revalidatePath } from "next/cache";
import { getStore, SlotChangedError, SlotTakenError } from "@/lib/mentoring/store";
import { SLOT_PLACE_MAX, availabilityKey, availabilitySettings, type AvailabilityChange, type AvailabilitySettings } from "@/lib/mentoring/availability";
import { MAX_SLOT_CAPACITY, SPLIT_CHOICES, meetingPlaces, pickMeetingPlace, SLOT_HOURS, todayKST, safeMeetingLink } from "@/lib/mentoring/config";
import { mailDecision, mailEnabled, mailExtra, mailProposalDeclined, maybeSchedule } from "@/lib/mentoring/mail";
import { parseSendAt, whenLabel } from "@/lib/mentoring/mailQueue";
import { randomUUID } from "node:crypto";
import { canManageMentor, managementAccess } from "@/lib/mentoring/auth";
import { mentorSheetPath } from "@/lib/mentoring/access";
import { findMentor } from "@/content/mentors";
import { str, type FormState } from "@/lib/mentoring/form";
import { revalidateMentoring, siteUrl } from "@/lib/mentoring/site";
import { logMail, nextSession, projectFor } from "./action-helpers";

/** 멘토 관리: 예약 확정·거절·취소, 진행 정보, 추가 안내, 시간 편성, 제안 수락·거절 */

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
      ? `${await siteUrl()}${mentorSheetPath(updated.mentor, `p-${project.id}`)}`
      : `${await siteUrl()}/mentoring/request/${updated.token}`;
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
    // 장소는 여러 곳 (한 줄에 하나씩 저장)
    const places = meetingPlaces(form.getAll("place").map((x) => String(x).replace(/\s+/g, " ").trim().slice(0, 300)).join("\n"));
    await store.setMeetingDefaults(mentor.slug, { place: places.join("\n"), link });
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
  const sent = await mailDecision(updated, `${await siteUrl()}/mentoring/request/${updated.token}`, true, await projectFor(store, updated.mentor, updated.project));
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
  const url = `${await siteUrl()}/mentoring/request/${booking.token}`;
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
  const { project, in_person, remote, capacity, split, place } = value as Record<string, unknown>;
  return (project === null || (typeof project === "string" && project.length > 0 && project.length <= 40))
    && typeof in_person === "boolean" && typeof remote === "boolean"
    && (capacity === undefined || (typeof capacity === "number" && Number.isInteger(capacity) && capacity >= 1 && capacity <= MAX_SLOT_CAPACITY))
    // 1:1 나누기(2~4칸)와 그룹 인원은 함께 쓰지 않는다
    && (split === undefined || (typeof split === "number" && (SPLIT_CHOICES as readonly number[]).includes(split) && (capacity === undefined || capacity === 1)))
    // 시간별 대면 장소 (대면이 꺼진 칸이면 저장할 때 뺀다)
    && (place === undefined || (typeof place === "string" && place.trim().length > 0 && place.length <= SLOT_PLACE_MAX));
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
      meeting_place: proposal.meeting_mode === "in_person" ? pickMeetingPlace(defaults.place, null) : "",
      meeting_link: proposal.meeting_mode === "remote" ? defaults.link : "",
    });
    const booking = await store.updateBooking(created.id, { status: "confirmed", mentor_note: str(form, "note", 1000), decided_at: new Date().toISOString() }, mentor);
    await store.updateProposal(proposal.id, { status: "accepted", booking_token: created.token, mentor_note: str(form, "note", 1000), decided_at: new Date().toISOString() }, mentor);
    if (booking) await logMail(store, booking, await mailDecision(booking, `${await siteUrl()}/mentoring/request/${booking.token}`, false, project), "confirmed");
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
  if (updated) await mailProposalDeclined(updated, `${await siteUrl()}/mentoring/request/${updated.token}`, await projectFor(store, updated.mentor, updated.project));
  revalidatePath("/mentoring/admin");
}
