import { getStore, type AnyStore } from "@/lib/mentoring/store";
import { oneOnOneRoundNos, teamKey, usesRoundKinds, type Booking, type MailLogEntry, type Project } from "@/lib/mentoring/config";
import { managementAccess } from "@/lib/mentoring/auth";
import { checkSchedulePassword, mentorSheetPath } from "@/lib/mentoring/access";
import { readSheetPassword } from "@/lib/mentoring/sheetPassword";
import { siteUrl } from "@/lib/mentoring/site";
import { sendText, smsEnabled } from "@/lib/mentoring/sms";
import { bookingText, TEXT_KINDS } from "@/lib/mentoring/smsText";

/** 멘토링 서버 액션들이 함께 쓰는 도우미 */

/**
 * 멘티에게 보낸 메일을 예약의 메일 기록에 더한다. 보내지 못했으면(subject가 false) 남기지 않는다.
 * 기록 열(mail_log)을 아직 만들지 않은 저장소에서는 실패해도 메일 흐름은 그대로 둔다.
 * 확정·거절·취소·진행 정보 변경은 메일이 나간 뒤에만 문자로도 알린다 (메일을 다시 보내도 문자가 겹치지 않게).
 * 멘토가 문자를 꺼 두었으면 보내지 않는다
 */
/** 멘토가 문자를 켜 두었는지. 설정을 못 읽으면 보내지 않는다 (꺼 둔 멘토에게 보내면 안 되므로) */
async function textsOn(store: AnyStore, mentor: string) {
  return store.getMailSettings(mentor).then((s) => s.sms, (e) => {
    console.error("[mentoring sms setting]", e);
    return false;
  });
}

export async function logMail(store: AnyStore, b: Booking, subject: string | false, kind: MailLogEntry["kind"], note?: string) {
  if (!subject) return;
  const text = TEXT_KINDS.includes(kind) && smsEnabled() && (await textsOn(store, b.mentor)) ? bookingText(b, kind, `${await siteUrl()}/mentoring/request/${b.token}`) : null;
  const sms = text ? await sendText(b.phone, text) : false;
  const entry: MailLogEntry = { at: new Date().toISOString(), kind, subject, ...(note ? { note } : {}), ...(sms ? { sms } : {}) };
  try {
    await store.updateBooking(b.id, { mail_log: [...(b.mail_log ?? []), entry] });
  } catch (e) {
    console.error("[mentoring mail log]", e);
  }
}

/** 프로젝트 시트의 비밀번호 해시와 프로젝트. 일반 일정 시트는 멘토 전용이라 멘티가 열 수 없다 (hash null) */
export async function sheetOf(store: AnyStore, mentor: string, projectId: string) {
  if (!projectId) return { project: null as Project | null, hash: null as string | null };
  const project = (await store.listProjects(mentor)).find((x) => x.id === projectId) ?? null;
  return { project, hash: project?.password_hash || null };
}

/** 이 팀(이메일)의 다음 회차. 이미 다 채웠으면 null */
export async function nextSession(store: AnyStore, project: Project, email: string) {
  const mine = (await store.listBookings(project.mentor)).filter(
    (b) => b.project === project.id && teamKey(b.email) === teamKey(email) && (b.status === "requested" || b.status === "confirmed")
  );
  // 1:1 회차 중 아직 신청하지 않은 가장 앞 회차 (그룹 회차는 건너뛴다)
  const rounds = oneOnOneRoundNos(project);
  if (!usesRoundKinds(project)) return mine.length < rounds.length ? mine.length + 1 : null;
  return rounds.find((no) => !mine.some((b) => b.session_no === no)) ?? null;
}

/** 메일 문구를 가져올 프로젝트 (없으면 null) */
export async function projectFor(store: AnyStore, mentor: string, id: string | null | undefined) {
  return id ? (await store.listProjects(mentor)).find((x) => x.id === id) ?? null : null;
}

export const sheetPath = (mentor: string, project: Project | null) => mentorSheetPath(mentor, project ? `p-${project.id}` : "profile");

/** 안내 메일에 넣을 시트 비밀번호. 메일에 넣지 않기로 했거나 지금 비밀번호와 다르면 빈칸 */
export async function mailPasswordOf(project: Project) {
  const { password, inMail } = readSheetPassword(project);
  return password && inMail && (await checkSchedulePassword(password, project.password_hash)) ? password : "";
}

export async function managedProject(id: string) {
  const access = await managementAccess();
  const store = getStore();
  if (!access || !store) return null;
  const scope = access.role === "mentor" ? access.mentor.slug : undefined;
  const project = (await store.listProjects(scope)).find((x) => x.id === id);
  return project ? { store, project, scope } : null;
}
