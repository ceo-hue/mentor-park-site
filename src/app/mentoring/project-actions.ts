"use server";

import { getStore } from "@/lib/mentoring/store";
import { isMeetingMode, MEETING_MODES, SESSION_NOTE_MAX, SCHEDULE_PASSWORD_MAX_LENGTH, SCHEDULE_PASSWORD_MIN_LENGTH, MAX_PROJECT_SESSIONS, teamKey, type GroupMode, type JoinMode, type RosterEntry } from "@/lib/mentoring/config";
import { previewMail } from "@/lib/mentoring/mail";
import QRCode from "qrcode";
import { DEFAULT_MAIL, MAIL_KINDS, type MailKind, type MailText, type MailTexts } from "@/lib/mentoring/mailText";
import { canManageMentor, managementAccess } from "@/lib/mentoring/auth";
import { hashSchedulePassword, mentorSheetPath } from "@/lib/mentoring/access";
import { findMentor } from "@/content/mentors";
import { readSheetPassword, sealSheetPassword } from "@/lib/mentoring/sheetPassword";
import { str, type FormState } from "@/lib/mentoring/form";
import { revalidateMentoring, siteUrl } from "@/lib/mentoring/site";
import { managedProject } from "./action-helpers";

/** 멘토 관리: 프로젝트 만들기·완료, 시트 비밀번호, 회차 완료, 프로젝트 정보·메일 문구·명단 */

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

/** 멘토 관리: 회차 진행 완료 체크 / 해제 */
export async function markSession(form: FormData) {
  const access = await managementAccess();
  const store = getStore();
  if (!access || !store) return;
  await store.updateBooking(str(form, "id", 60), { session_done: form.get("done") === "1" }, access.role === "mentor" ? access.mentor.slug : undefined);
  revalidateMentoring();
}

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
    // "대면" · "비대면" 또는 "both_대면"(대면 기본, 비대면도 가능) 같은 두 방식
    const raw = String(form.get(`mode_${no}`) ?? "");
    const both = raw.startsWith("both_");
    const mode = both ? raw.slice(5) : raw;
    const from = str(form, `from_${no}`, 10);
    const until = str(form, `until_${no}`, 10);
    const place = str(form, `place_${no}`, 120);
    const note = String(form.get(`note_${no}`) ?? "").replace(/\r\n/g, "\n").trim().slice(0, SESSION_NOTE_MAX);
    if (!title) continue;
    if (!isMeetingMode(mode)) return { error: `${no}회차 방식을 골라 주세요.` };
    if ((from && !/^\d{4}-\d{2}-\d{2}$/.test(from)) || (until && !/^\d{4}-\d{2}-\d{2}$/.test(until))) return { error: `${no}회차 기간을 다시 확인해 주세요.` };
    if (from && until && from > until) return { error: `${no}회차 시작일이 끝나는 날보다 늦습니다.` };
    const inPerson = both || mode === "in_person";
    plan.push({ no, title, mode, ...(both ? { modes: [...MEETING_MODES] } : {}), ...(from ? { from } : {}), ...(until ? { until } : {}), ...(place && inPerson ? { place } : {}), ...(note ? { note } : {}) });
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
    modes: p.modes ?? null,
    title: p.title,
    note: p.note ?? null,
    period: p.from && p.until ? (p.from === p.until ? md(p.from) : `${md(p.from)} ~ ${md(p.until)}`) : p.until ? `${md(p.until)}까지` : p.from ? `${md(p.from)}부터` : "",
  }));
  const sample = project.roster?.[0] ? { name: project.roster[0].name, org: project.roster[0].item ?? "" } : { name: "홍길동", org: "온에어팀" };
  const qr = await QRCode.toDataURL(`${await siteUrl()}${mentorSheetPath(project.mentor, `p-${project.id}`)}`, { width: 260, margin: 2 });
  const mail = previewMail(kind, { mentor: project.mentor, name: project.name, intro: project.intro ?? "", mail: { ...(project.mail ?? {}), [kind]: draft }, plan }, sample, qr);
  return { subject: mail.subject, html: mail.html };
}

/** 참가자 카드에서 고치는 한 사람 */
export type ParticipantInput = { name: string; email: string; phone?: string; company?: string; item?: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const cleanParticipant = (x: ParticipantInput) => ({
  name: String(x?.name ?? "").trim().slice(0, 40),
  email: String(x?.email ?? "").trim().slice(0, 120),
  phone: String(x?.phone ?? "").trim().slice(0, 30),
  company: String(x?.company ?? "").trim().slice(0, 120),
  item: String(x?.item ?? "").trim().slice(0, 120),
});

/**
 * 명단 한 곳을 바꾸고 저장한다 (참가자 카드의 추가·수정·빼기가 함께 쓴다).
 * 규칙은 명단 저장과 같다: 이름·이메일 필수, 이메일 중복 금지, 200명까지, 신청한 사람은 빼거나 이메일을 바꿀 수 없다.
 */
async function changeRoster(id: string, change: (roster: RosterEntry[]) => RosterEntry[] | string): Promise<FormState> {
  const found = await managedProject(String(id).slice(0, 40));
  if (!found) return { error: "권한이 없거나 프로젝트를 찾지 못했습니다." };
  const { store, project, scope } = found;
  const next = change((project.roster ?? []).map((r) => ({ ...r })));
  if (typeof next === "string") return { error: next };
  const seen = new Set<string>();
  for (const r of next) {
    if (!r.name || !EMAIL_RE.test(r.email)) return { error: `${r.name || r.email || "참가자"}의 이름과 이메일을 확인해 주세요.` };
    const key = teamKey(r.email);
    if (seen.has(key)) return { error: `${r.email} 이메일이 이미 명단에 있습니다.` };
    seen.add(key);
  }
  if (next.length > 200) return { error: "명단은 200명까지 넣을 수 있습니다." };
  const booked = new Set(
    (await store.listBookings(project.mentor)).filter((b) => b.project === project.id && (b.status === "requested" || b.status === "confirmed")).map((b) => teamKey(b.email))
  );
  const missing = (project.roster ?? []).filter((r) => booked.has(teamKey(r.email)) && !seen.has(teamKey(r.email)));
  if (missing.length) return { error: `이미 신청한 ${missing.map((r) => r.name).join(", ")} 대표님은 명단에서 빼거나 이메일을 바꿀 수 없습니다. 먼저 신청을 취소해 주세요.` };
  await store.updateProject(project.id, { roster: next.length ? next : null }, scope);
  revalidateMentoring();
  return { ok: true };
}

const entryOf = (x: ReturnType<typeof cleanParticipant>, old?: RosterEntry): RosterEntry => ({
  name: x.name,
  email: x.email,
  phone: x.phone,
  ...(x.company ? { company: x.company } : {}),
  ...(x.item ? { item: x.item } : {}),
  ...(old?.self ? { self: true, ...(old.joined_at ? { joined_at: old.joined_at } : {}) } : {}),
});

/** 참가자 카드: 여러 명을 한 번에 명단에 더한다 (빈 줄은 건너뛴다) */
export async function addParticipants(id: string, people: ParticipantInput[]): Promise<FormState> {
  const rows = (Array.isArray(people) ? people : []).slice(0, 200).map(cleanParticipant).filter((x) => x.name || x.email);
  if (!rows.length) return { error: "추가할 참가자의 이름과 이메일을 적어 주세요." };
  return changeRoster(id, (roster) => [...roster, ...rows.map((x) => entryOf(x))]);
}

/** 참가자 카드: 한 사람의 정보를 고친다. 명단에 없던 사람(명단 없이 신청한 사람)이면 명단에 넣는다 */
export async function saveParticipant(id: string, original: string, person: ParticipantInput): Promise<FormState> {
  const x = cleanParticipant(person);
  const key = teamKey(String(original ?? ""));
  return changeRoster(id, (roster) => {
    const i = roster.findIndex((r) => teamKey(r.email) === key);
    if (i < 0) return [...roster, entryOf(x)];
    const next = [...roster];
    next[i] = entryOf(x, roster[i]);
    return next;
  });
}

/** 참가자 카드: 명단에서 뺀다 (신청한 사람은 뺄 수 없다) */
export async function removeParticipant(id: string, email: string): Promise<FormState> {
  const key = teamKey(String(email ?? ""));
  return changeRoster(id, (roster) => (roster.some((r) => teamKey(r.email) === key) ? roster.filter((r) => teamKey(r.email) !== key) : "명단에 없는 참가자입니다."));
}

/** 멘토 관리: 참가 방식 (명단 전용 / 공개 참가) */
export async function setJoinMode(id: string, mode: JoinMode): Promise<FormState> {
  if (mode !== "roster" && mode !== "open") return { error: "참가 방식을 다시 골라 주세요." };
  const found = await managedProject(String(id).slice(0, 40));
  if (!found) return { error: "권한이 없거나 프로젝트를 찾지 못했습니다." };
  try {
    await found.store.updateProject(found.project.id, { join_mode: mode }, found.scope);
  } catch (e) {
    console.error(e);
    return { error: "참가 방식을 저장하지 못했습니다. Supabase에서 mentor_project_join.sql을 먼저 실행해야 합니다." };
  }
  revalidateMentoring();
  return { ok: true };
}
