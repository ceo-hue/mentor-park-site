"use server";

import { optionalIssue } from "@/lib/legal";

import { MENTOR_CLOSED, mentorClosed } from "@/lib/site/mentor-closed";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { pushToMentor } from "@/lib/mentoring/push";
import { getStore, SlotChangedError, SlotTakenError } from "@/lib/mentoring/store";
import { allowsMeetingMode, dateLabel, isGroupRound, slotPlace, slotSplit, splitStarts, isMeetingMode, pickMeetingPlace, sessionModes, sessionPlaces, type MeetingMode, SCHEDULE_PASSWORD_MAX_LENGTH, SCHEDULE_PASSWORD_MIN_LENGTH, SLOT_HOURS, todayKST, MAX_PROPOSAL_OPTIONS, teamKey, type ProposalOption } from "@/lib/mentoring/config";
import { mailDecision, mailNewProposal, mailNewRequest, mailProposalReceived, mailReceived } from "@/lib/mentoring/mail";
import { accessKey, checkSchedulePassword, hasScheduleAccess, setScheduleAccessCookie } from "@/lib/mentoring/access";
import { findMentor } from "@/content/mentors";
import { str, type FormState } from "@/lib/mentoring/form";
import { revalidateMentoring, siteUrl } from "@/lib/mentoring/site";
import { logMail, nextSession, sheetOf, sheetPath } from "./action-helpers";
import { JOIN_CLOSED, joinIfOpen, outsideRoster } from "@/lib/mentoring/roster-join";

/** 멘티 쪽: 시트 열기, 시간 신청, 원하는 시간 제안, 명단에서 바로 신청 */

export async function unlockSchedule(_prev: FormState, form: FormData): Promise<FormState> {
  const mentor = findMentor(str(form, "mentor", 60));
  if (!mentor) return { error: "멘토를 다시 선택해 주세요." };
  if (await mentorClosed(mentor.slug)) return { error: MENTOR_CLOSED };
  const password = form.get("password");
  if (typeof password !== "string" || password.length < SCHEDULE_PASSWORD_MIN_LENGTH || password.length > SCHEDULE_PASSWORD_MAX_LENGTH) {
    return { error: "비밀번호가 맞지 않습니다." };
  }
  const store = getStore();
  if (!store) return { error: "예약 시스템을 준비하고 있습니다." };
  const { project, hash: passwordHash } = await sheetOf(store, mentor.slug, str(form, "project", 40));
  if (!passwordHash) return { error: project ? "멘토가 아직 이 시트의 비밀번호를 설정하지 않았습니다." : "안내받은 멘토링 링크로 접속해 주세요." };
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
  if (await mentorClosed(mentor.slug)) return { error: MENTOR_CLOSED };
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
  const optionalError = optionalIssue(form,"booking");
  if (optionalError) return optionalError;
  const message = str(form, "message", 2000);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !SLOT_HOURS.includes(hour as (typeof SLOT_HOURS)[number])) return { error: "시간을 다시 선택해 주세요." };
  if (date < todayKST()) return { error: "지난 날짜는 신청할 수 없습니다." };
  if (!name || !org || !email || !phone) return { error: "이름, 소속, 이메일, 연락처를 모두 입력해 주세요." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "이메일 주소를 확인해 주세요." };
  if (form.get("consent") !== "on") return { error: "개인정보 수집·이용에 동의해 주세요." };
  if (outsideRoster(project, email)) return { error: JOIN_CLOSED };

  const avail = await store.listAvailability(mentor.slug);
  const slot = avail.find((a) => a.date === date && a.hour === hour);
  if (!slot || (slot.project ?? null) !== (project?.id ?? null)) return { error: "선택한 시간은 멘토 가능 시간이 아닙니다. 다른 시간을 골라 주세요." };
  // 1:1 나누기 칸이면 고른 시작 분과 길이
  const part = splitPart(slot, form.get("minute"));
  if (!part) return { error: "시작 시간을 골라 주세요." };
  const sessionNo = project ? await nextSession(store, project, email) : null;
  if (project && !sessionNo) return { error: `이 멘토링의 1:1 회차를 이미 모두 신청했습니다.` };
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
      mentor: mentor.slug, date, hour, ...part, name, org, email, phone, message, meeting_mode: meetingMode,
      project: project?.id ?? null, session_no: sessionNo,
      // 멘토가 이 시간에 정한 장소가 있으면 그 장소, 아니면 참가자가 고른 장소
      meeting_place: meetingMode === "in_person" ? slotPlace(slot) || pickMeetingPlace(defaults.place, form.get("meeting_place")) : "",
      meeting_link: meetingMode === "remote" ? defaults.link : "",
    });
  } catch (e) {
    if (e instanceof SlotTakenError) return { error: "방금 자리가 찼거나 이미 신청한 시간입니다. 다른 시간을 골라 주세요." };
    if (e instanceof SlotChangedError) return { error: "시간이나 진행 방식이 바뀌었습니다. 일정을 다시 열어 확인해 주세요." };
    console.error(e);
    return { error: "신청을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }

  // 공개 참가 멘토링면 신청한 사람을 참가자 명단에도 넣는다
  await joinIfOpen(store, project, { name, email, phone, company: org });
  const base = await siteUrl();
  const [, received] = await Promise.all([
    mailNewRequest(booking, `${base}/mentoring/admin?mentor=${mentor.slug}&booking=${booking.id}`),
    mailReceived(booking, `${base}/mentoring/request/${booking.token}`, project),
  ]);
  await logMail(store, booking, received, "received");
  // 멘토 스마트폰 알림 (응답을 늦추지 않게 뒤에서)
  after(() => pushToMentor(mentor.slug, {
    title: `새 멘토링 신청 · ${dateLabel(booking.date)} ${booking.hour}시`,
    body: `${booking.name}${booking.org ? ` (${booking.org})` : ""}${project ? ` · ${project.name}` : ""}`,
    url: `/mentoring/admin?mentor=${mentor.slug}&booking=${booking.id}`,
    tag: `booking-${booking.id}`,
  }));
  revalidatePath("/mentoring/schedule");
  revalidatePath("/mentoring/mentors/[slug]", "page");
  redirect(`/mentoring/request/${booking.token}`);
}

/** 멘티: 열린 시간이 맞지 않을 때 원하는 시간을 최대 3개 제안 */
export async function requestProposal(_prev: FormState, form: FormData): Promise<FormState> {
  const store = getStore();
  if (!store) return { error: "예약 시스템을 준비하고 있습니다. 잠시 후 다시 시도해 주세요." };
  if (str(form, "website")) return { error: "제안을 처리하지 못했습니다." };

  const mentor = findMentor(str(form, "mentor", 60));
  if (!mentor) return { error: "멘토를 다시 선택해 주세요." };
  if (await mentorClosed(mentor.slug)) return { error: MENTOR_CLOSED };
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
  const optionalError = optionalIssue(form,"proposal");
  if (optionalError) return optionalError;
  const message = str(form, "message", 2000);
  if (!name || !org || !email || !phone) return { error: "이름, 소속, 이메일, 연락처를 모두 입력해 주세요." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "이메일 주소를 확인해 주세요." };
  if (form.get("consent") !== "on") return { error: "개인정보 수집·이용에 동의해 주세요." };
  if (outsideRoster(project, email)) return { error: JOIN_CLOSED };
  const rawMode = form.get("meeting_mode");
  const meetingMode = isMeetingMode(rawMode) ? rawMode : null;

  let proposal;
  try {
    proposal = await store.createProposal({ mentor: mentor.slug, project: project?.id ?? null, options, meeting_mode: meetingMode, name, org, email, phone, message });
  } catch (e) {
    console.error(e);
    return { error: "제안을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }
  await joinIfOpen(store, project, { name, email, phone, company: org });
  const base = await siteUrl();
  await Promise.all([
    mailNewProposal(proposal, `${base}/mentoring/admin?mentor=${mentor.slug}&proposal=${proposal.id}`),
    mailProposalReceived(proposal, `${base}/mentoring/request/${proposal.token}`, project),
  ]);
  after(() => pushToMentor(mentor.slug, {
    title: `새 시간 제안 · 후보 ${proposal.options.length}개`,
    body: `${proposal.name}${proposal.org ? ` (${proposal.org})` : ""} · ${proposal.options.map((o) => `${dateLabel(o.date)} ${o.hour}시`).join(", ")}`,
    url: `/mentoring/admin?mentor=${mentor.slug}&proposal=${proposal.id}`,
    tag: `proposal-${proposal.id}`,
  }));
  revalidatePath("/mentoring/admin");
  redirect(`/mentoring/request/${proposal.token}`);
}


export type RosterState = { error?: string; booked?: { no: number; date: string; hour: number; minute: number; minutes: number; mode: MeetingMode; token: string }[] };

/** 1:1 나누기 칸이면 고른 시작 분이 나눈 경계에 있어야 한다. 나누지 않은 칸은 정각 한 시간 (값을 넣지 않는다) */
function splitPart(slot: { split?: number | null }, raw: FormDataEntryValue | string | null): { minute?: number; minutes?: number } | null {
  const split = slotSplit(slot.split ?? 1);
  if (split === 1) return {};
  const minute = Number(raw);
  return raw !== null && raw !== "" && splitStarts(split).includes(minute) ? { minute, minutes: 60 / split } : null;
}

/** 멘티: 명단에서 본인 이름을 고르고 회차별 시간을 골라 신청 → 즉시 확정 */
export async function rosterBook(_prev: RosterState, form: FormData): Promise<RosterState> {
  const store = getStore();
  if (!store) return { error: "예약 시스템을 준비하고 있습니다. 잠시 후 다시 시도해 주세요." };
  const mentor = findMentor(str(form, "mentor", 60));
  if (!mentor) return { error: "멘토를 다시 선택해 주세요." };
  if (await mentorClosed(mentor.slug)) return { error: MENTOR_CLOSED };
  const { project, hash } = await sheetOf(store, mentor.slug, str(form, "project", 40));
  if (!project?.roster?.length || !project.plan?.length) return { error: "신청 페이지를 다시 열어 주세요." };
  if (!hash || !(await hasScheduleAccess(accessKey(mentor.slug, project.id), hash))) return { error: "페이지를 다시 열고 비밀번호를 입력해 주세요." };
  if (project.status === "completed") return { error: "완료된 프로그램입니다." };

  const person = project.roster[Number(form.get("person"))];
  if (!person) return { error: "본인 이름을 선택해 주세요." };
  if (form.get("consent") !== "on") return { error: "개인정보 이용에 동의해 주세요." };

  // 그룹 회차는 시간 칸으로 예약하지 않는다
  const picks = project.plan
    .filter((plan) => !isGroupRound(plan))
    .map((plan) => ({ plan, raw: str(form, `slot_${plan.no}`, 20) }))
    .filter((x) => x.raw)
    .map(({ plan, raw }) => {
      const [date, hour, minute] = raw.split("|");
      // 대면·비대면을 고를 수 있는 회차는 참가자가 고른 방식, 아니면 회차 방식
      const picked = form.get(`mode_${plan.no}`);
      const mode = isMeetingMode(picked) && sessionModes(plan).includes(picked) ? picked : plan.mode;
      return { plan, date, hour: Number(hour), minute: minute ?? null, mode };
    });
  if (!picks.length) return { error: "신청할 시간을 하나 이상 골라 주세요." };
  if (new Set(picks.map((x) => `${x.date}|${x.hour}`)).size < picks.length) return { error: "두 회차에 같은 시간을 고를 수는 없습니다. 회차마다 다른 시간을 골라 주세요." };

  const [avail, bookings, defaults] = await Promise.all([
    store.listAvailability(mentor.slug),
    store.listBookings(mentor.slug),
    store.getMeetingDefaults(mentor.slug),
  ]);
  const mine = bookings.filter((b) => b.project === project.id && teamKey(b.email) === teamKey(person.email) && (b.status === "requested" || b.status === "confirmed"));
  const today = todayKST();
  const parts = new Map<number, { minute?: number; minutes?: number }>();
  const slotPlaces = new Map<number, string>();
  for (const { plan, date, hour, minute, mode } of picks) {
    if (mine.some((b) => b.session_no === plan.no)) return { error: `${plan.no}회차는 이미 신청되어 있습니다.` };
    if (mine.some((b) => b.date === date && b.hour === hour)) return { error: `${plan.no}회차로 고른 시간은 이미 다른 회차로 신청한 시간입니다.` };
    const slot = avail.find((a) => a.date === date && a.hour === hour && a.project === project.id);
    const fits = slot && slot[mode] && (!plan.from || date >= plan.from) && (!plan.until || date <= plan.until) && date >= today;
    if (!fits) return { error: `${plan.no}회차 시간을 다시 골라 주세요.` };
    const part = splitPart(slot, minute);
    if (!part) return { error: `${plan.no}회차 시작 시간을 골라 주세요.` };
    parts.set(plan.no, part);
    slotPlaces.set(plan.no, slotPlace(slot));
  }

  const booked: NonNullable<RosterState["booked"]> = [];
  for (const { plan, date, hour, mode } of picks) {
    try {
      const created = await store.createBooking({
        mentor: mentor.slug, date, hour, ...parts.get(plan.no), meeting_mode: mode,
        name: person.name, org: person.company || person.item || project.name, email: person.email, phone: person.phone,
        message: `${project.name} ${plan.no}회차 · ${plan.title}`,
        project: project.id, session_no: plan.no,
        // 멘토가 이 시간에 정한 장소 → 이 회차에 정한 장소 → 참가자가 고른 장소
        meeting_place: mode === "in_person" ? slotPlaces.get(plan.no) || pickMeetingPlace(defaults.place, sessionPlaces(defaults.place, plan).length === 1 ? sessionPlaces(defaults.place, plan)[0] : form.get(`place_${plan.no}`)) : "",
        meeting_link: mode === "remote" ? defaults.link : "",
      });
      const done = project.instant
        ? await store.updateBooking(created.id, { status: "confirmed", decided_at: new Date().toISOString() }, mentor.slug)
        : created;
      if (done) {
        booked.push({ no: plan.no, date, hour, minute: done.minute ?? 0, minutes: done.minutes ?? 60, mode, token: done.token });
        const url = `${await siteUrl()}/mentoring/request/${done.token}`;
        await logMail(store, done, await (project.instant ? mailDecision(done, url, false, project) : mailReceived(done, url, project)), project.instant ? "confirmed" : "received");
      }
    } catch (e) {
      revalidateMentoring();
      if (e instanceof SlotTakenError) return { error: `${plan.no}회차로 고른 시간은 방금 자리가 찼습니다. 다른 시간을 골라 주세요.`, booked };
      console.error(e);
      return { error: "신청을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.", booked };
    }
  }
  revalidateMentoring();
  return { booked };
}
