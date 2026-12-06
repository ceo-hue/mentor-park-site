import { getStore, type AnyStore } from "@/lib/mentoring/store";
import { teamKey, type Booking, type MailLogEntry, type Project } from "@/lib/mentoring/config";
import { managementAccess } from "@/lib/mentoring/auth";
import { checkSchedulePassword, mentorSheetPath } from "@/lib/mentoring/access";
import { readSheetPassword } from "@/lib/mentoring/sheetPassword";

/** 멘토링 서버 액션들이 함께 쓰는 도우미 */

/**
 * 멘티에게 보낸 메일을 예약의 메일 기록에 더한다. 보내지 못했으면(subject가 false) 남기지 않는다.
 * 기록 열(mail_log)을 아직 만들지 않은 저장소에서는 실패해도 메일 흐름은 그대로 둔다.
 */
export async function logMail(store: AnyStore, b: Booking, subject: string | false, kind: MailLogEntry["kind"], note?: string) {
  if (!subject) return;
  const entry: MailLogEntry = { at: new Date().toISOString(), kind, subject, ...(note ? { note } : {}) };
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
  const used = (await store.listBookings(project.mentor)).filter(
    (b) => b.project === project.id && teamKey(b.email) === teamKey(email) && (b.status === "requested" || b.status === "confirmed")
  ).length;
  return used < project.sessions ? used + 1 : null;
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
