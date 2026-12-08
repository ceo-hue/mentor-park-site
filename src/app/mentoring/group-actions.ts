"use server";

import { randomBytes } from "node:crypto";
import { after } from "next/server";
import { pushToMentor } from "@/lib/mentoring/push";
import { findMentor } from "@/content/mentors";
import { accessKey, hasScheduleAccess } from "@/lib/mentoring/access";
import { managementAccess } from "@/lib/mentoring/auth";
import {
  groupWhen,
  hasGroups,
  isGroupMode,
  isMeetingMode,
  MAX_GROUP_CAPACITY,
  MAX_GROUPS,
  teamKey,
  type GroupSignup,
  type MailLogEntry,
  type Project,
  type ProjectGroup,
  type ProjectMentor,
} from "@/lib/mentoring/config";
import { mailGroupJoined } from "@/lib/mentoring/mail";
import { getStore, GroupSignupError, type AnyStore, type GroupSignupProblem } from "@/lib/mentoring/store";
import { str, type FormState } from "@/lib/mentoring/form";
import { revalidateMentoring } from "@/lib/mentoring/site";
import { managedProject } from "./action-helpers";
import { joinIfOpen } from "@/lib/mentoring/roster-join";

/** 그룹 멘토링: 멘토진·그룹 설정 (멘토 관리)과 그룹 신청 (멘티) */

const all = (f: FormData, k: string, max = 200) => f.getAll(k).map((v) => String(v).trim().slice(0, max));
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const ID = /^[a-z0-9]{3,16}$/;
const newId = (prefix: string) => `${prefix}${randomBytes(4).toString("hex")}`;

const live = (s: GroupSignup) => s.status === "confirmed";
const PROBLEM: Record<GroupSignupProblem, (group: string) => string> = {
  full: (g) => `${g}은(는) 방금 정원이 찼습니다. 다른 그룹을 골라 주세요.`,
  dup: (g) => `이미 ${g}에 신청되어 있습니다.`,
  limit: () => "신청할 수 있는 그룹 수를 넘었습니다.",
  missing: (g) => `${g}을(를) 찾지 못했습니다. 페이지를 새로 고쳐 주세요.`,
};

/* ---------- 멘토 관리: 프로젝트 멘토진 ---------- */

/** 프로젝트 멘토진 저장. 뺀 멘토는 그룹 배정에서도 빠진다 */
export async function saveCrew(_prev: FormState, form: FormData): Promise<FormState> {
  const found = await managedProject(str(form, "id", 40));
  if (!found) return { error: "권한이 없거나 프로젝트를 찾지 못했습니다." };
  const { store, project, scope } = found;
  const ids = all(form, "cid", 20);
  const names = all(form, "cname", 40);
  const orgs = all(form, "corg", 80);
  const emails = all(form, "cemail", 120);
  const phones = all(form, "cphone", 30);
  const crew: ProjectMentor[] = [];
  for (let i = 0; i < names.length; i++) {
    if (!names[i] && !emails[i] && !orgs[i]) continue;
    if (!names[i]) return { error: `${i + 1}번째 멘토의 이름을 입력해 주세요.` };
    if (emails[i] && !EMAIL.test(emails[i])) return { error: `${names[i]} 멘토의 이메일을 확인해 주세요.` };
    const id = ID.test(ids[i] ?? "") && !crew.some((c) => c.id === ids[i]) ? ids[i] : newId("m");
    crew.push({ id, name: names[i], ...(orgs[i] ? { org: orgs[i] } : {}), ...(emails[i] ? { email: emails[i] } : {}), ...(phones[i] ? { phone: phones[i] } : {}) });
  }
  if (crew.length > 50) return { error: "멘토진은 50명까지 넣을 수 있습니다." };
  const kept = new Set(crew.map((c) => c.id));
  const groups = project.groups?.map((g) => ({ ...g, mentors: g.mentors.filter((m) => kept.has(m)) })) ?? null;
  try {
    await store.updateProject(project.id, { crew: crew.length ? crew : null, ...(groups ? { groups } : {}) }, scope);
  } catch (e) {
    console.error(e);
    return { error: "저장하지 못했습니다. Supabase에서 mentor_group_mentoring.sql을 먼저 실행해 주세요." };
  }
  revalidateMentoring();
  return { ok: true };
}

/* ---------- 멘토 관리: 그룹 설정 ---------- */

/** 운영 방식(1:1·그룹)과 그룹 목록 저장. 신청자가 있는 그룹은 지우거나 정원을 신청자 수보다 줄일 수 없다 */
export async function saveGroups(_prev: FormState, form: FormData): Promise<FormState> {
  const found = await managedProject(str(form, "id", 40));
  if (!found) return { error: "권한이 없거나 프로젝트를 찾지 못했습니다." };
  const { store, project, scope } = found;
  const rawMode = str(form, "group_mode", 10);
  const groupMode = isGroupMode(rawMode) ? rawMode : null;
  const oneOnOne = form.get("one_on_one") === "on";
  if (!groupMode && !oneOnOne) return { error: "1:1 회차 예약과 그룹 멘토링 중 하나는 켜 주세요." };

  const crew = new Set((project.crew ?? []).map((c) => c.id));
  const ids = all(form, "gid", 20);
  const names = all(form, "gname", 30);
  const caps = all(form, "gcap", 5);
  const dates = all(form, "gdate", 10);
  const starts = all(form, "gstart", 5);
  const ends = all(form, "gend", 5);
  const modes = all(form, "gmode", 10);
  const places = all(form, "gplace", 300);
  const notes = form.getAll("gnote").map((v) => String(v).replace(/\r\n/g, "\n").trim().slice(0, 500));
  const groups: ProjectGroup[] = [];
  for (let i = 0; i < ids.length; i++) {
    const label = names[i] || `${i + 1}번째 그룹`;
    if (!names[i]) return { error: `${i + 1}번째 그룹의 이름을 입력해 주세요.` };
    const capacity = Number(caps[i]);
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > MAX_GROUP_CAPACITY) return { error: `${label} 정원을 1~${MAX_GROUP_CAPACITY}명으로 정해 주세요.` };
    if (dates[i] && !DATE.test(dates[i])) return { error: `${label} 날짜를 다시 확인해 주세요.` };
    if ((starts[i] && !TIME.test(starts[i])) || (ends[i] && !TIME.test(ends[i]))) return { error: `${label} 시간을 다시 확인해 주세요.` };
    if (starts[i] && ends[i] && starts[i] >= ends[i]) return { error: `${label} 끝나는 시간이 시작 시간보다 빠릅니다.` };
    const id = ID.test(ids[i]) && !groups.some((g) => g.id === ids[i]) ? ids[i] : newId("g");
    const mentors = all(form, `gmentors_${ids[i]}`, 20).filter((m, k, list) => crew.has(m) && list.indexOf(m) === k);
    const session = groupMode === "session";
    const mode = modes[i];
    groups.push({
      id,
      name: names[i],
      capacity,
      mentors,
      ...(session && dates[i] ? { date: dates[i] } : {}),
      ...(session && starts[i] ? { start: starts[i] } : {}),
      ...(session && ends[i] ? { end: ends[i] } : {}),
      ...(isMeetingMode(mode) ? { mode } : {}),
      ...(places[i] ? { place: places[i] } : {}),
      ...(notes[i] ? { note: notes[i] } : {}),
    });
  }
  if (groups.length > MAX_GROUPS) return { error: `그룹은 ${MAX_GROUPS}개까지 만들 수 있습니다.` };
  if (groupMode && !groups.length) return { error: "그룹을 하나 이상 만들어 주세요." };
  const pick = Number(form.get("group_pick") ?? 1);
  if (!Number.isInteger(pick) || pick < 1 || pick > 20) return { error: "1인당 신청 그룹 수를 1~20으로 정해 주세요." };

  const signups = (await store.listGroupSignups(project.mentor)).filter((s) => s.project === project.id && live(s));
  for (const old of project.groups ?? []) {
    const taken = signups.filter((s) => s.group_id === old.id).length;
    if (!taken) continue;
    const next = groups.find((g) => g.id === old.id);
    if (!next || !groupMode) return { error: `${old.name}에 신청한 ${taken}명이 있어 지울 수 없습니다. 먼저 신청을 취소하거나 다른 그룹으로 옮겨 주세요.` };
    if (next.capacity < taken) return { error: `${next.name}에 이미 ${taken}명이 신청해 정원을 ${taken}명보다 줄일 수 없습니다.` };
  }

  try {
    await store.updateProject(project.id, { one_on_one: oneOnOne, group_mode: groupMode, groups: groups.length ? groups : null, group_pick: pick }, scope);
  } catch (e) {
    console.error(e);
    return { error: "저장하지 못했습니다. Supabase에서 mentor_group_mentoring.sql을 먼저 실행해 주세요." };
  }
  revalidateMentoring();
  return { ok: true };
}

/* ---------- 멘토 관리: 신청자 취소·옮기기·직접 추가 ---------- */

async function managedSignup(form: FormData) {
  const access = await managementAccess();
  const store = getStore();
  if (!access || !store) return null;
  const projectId = str(form, "project", 40);
  const project = (await store.listProjects(access.role === "mentor" ? access.mentor.slug : undefined)).find((x) => x.id === projectId);
  if (!project) return null;
  const signup = (await store.listGroupSignups(project.mentor)).find((s) => s.id === str(form, "signup", 60) && s.project === project.id);
  return signup ? { store, project, signup } : null;
}

/** 그룹 신청 취소 (자리가 다시 열린다) */
export async function cancelGroupSignup(_prev: FormState, form: FormData): Promise<FormState> {
  const found = await managedSignup(form);
  if (!found) return { error: "신청을 찾지 못했습니다." };
  await found.store.updateGroupSignup(found.signup.id, { status: "cancelled", cancelled_at: new Date().toISOString() }, found.project.mentor);
  revalidateMentoring();
  return { ok: true };
}

/** 다른 그룹으로 옮기기 (옮길 그룹의 정원을 확인한다) */
export async function moveGroupSignup(_prev: FormState, form: FormData): Promise<FormState> {
  const found = await managedSignup(form);
  if (!found) return { error: "신청을 찾지 못했습니다." };
  const group = found.project.groups?.find((g) => g.id === str(form, "group", 20));
  if (!group) return { error: "옮길 그룹을 골라 주세요." };
  if (group.id === found.signup.group_id) return { ok: true };
  try {
    await found.store.updateGroupSignup(found.signup.id, { group_id: group.id }, found.project.mentor);
  } catch (e) {
    if (e instanceof GroupSignupError) return { error: PROBLEM[e.problem](group.name) };
    throw e;
  }
  revalidateMentoring();
  return { ok: true };
}

/** 멘토가 그룹에 사람을 직접 넣는다 (명단에서 고르거나 직접 입력). mail이 켜져 있으면 확정 메일을 보낸다 */
export async function addGroupMember(_prev: FormState, form: FormData): Promise<FormState> {
  const found = await managedProject(str(form, "project", 40));
  if (!found) return { error: "권한이 없거나 프로젝트를 찾지 못했습니다." };
  const { store, project } = found;
  const group = project.groups?.find((g) => g.id === str(form, "group", 20));
  if (!group || !project.group_mode) return { error: "그룹을 다시 골라 주세요." };
  const fromRoster = str(form, "person", 5);
  const person = fromRoster !== "" ? project.roster?.[Number(fromRoster)] : null;
  const input = person
    ? { name: person.name, email: person.email, phone: person.phone ?? "", company: person.company ?? "", item: person.item ?? "" }
    : { name: str(form, "name", 40), email: str(form, "email", 120), phone: str(form, "phone", 30), company: str(form, "company", 120), item: str(form, "item", 120) };
  if (!input.name || !EMAIL.test(input.email)) return { error: "이름과 이메일을 확인해 주세요." };
  try {
    const created = await store.createGroupSignup({ mentor: project.mentor, project: project.id, group_id: group.id, ...input });
    if (form.get("mail") === "on") await sendJoinedMail(store, project, input.name, input.email, [created]);
  } catch (e) {
    if (e instanceof GroupSignupError) return { error: PROBLEM[e.problem](group.name) };
    console.error(e);
    return { error: "추가하지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }
  revalidateMentoring();
  return { ok: true };
}

/* ---------- 멘티: 그룹 신청 ---------- */

export type GroupSignupState = { error?: string; joined?: string[]; mailed?: boolean };

/**
 * 멘티: 그룹을 골라 신청 → 정원 안이면 바로 확정.
 * 명단이 있으면 본인 이름을 고르고 (연락처는 명단의 것을 쓴다), 없으면 직접 입력한다.
 */
export async function joinGroups(_prev: GroupSignupState, form: FormData): Promise<GroupSignupState> {
  const store = getStore();
  if (!store) return { error: "신청 시스템을 준비하고 있습니다. 잠시 후 다시 시도해 주세요." };
  const mentor = findMentor(str(form, "mentor", 60));
  if (!mentor) return { error: "멘토를 다시 선택해 주세요." };
  const project = (await store.listProjects(mentor.slug)).find((x) => x.id === str(form, "project", 40));
  if (!project || !hasGroups(project)) return { error: "신청 페이지를 다시 열어 주세요." };
  if (!project.password_hash || !(await hasScheduleAccess(accessKey(mentor.slug, project.id), project.password_hash))) return { error: "페이지를 다시 열고 비밀번호를 입력해 주세요." };
  if (project.status === "completed") return { error: "완료된 프로그램입니다." };
  if (form.get("consent") !== "on") return { error: "개인정보 이용에 동의해 주세요." };

  let input: { name: string; email: string; phone: string; company: string; item: string };
  if (project.roster?.length) {
    const person = project.roster[Number(form.get("person"))];
    if (!person) return { error: "본인 이름을 선택해 주세요." };
    input = { name: person.name, email: person.email, phone: person.phone ?? "", company: person.company ?? "", item: person.item ?? "" };
  } else {
    input = { name: str(form, "name", 40), email: str(form, "email", 120), phone: str(form, "phone", 30), company: str(form, "company", 120), item: str(form, "item", 120) };
    if (!input.name) return { error: "이름을 입력해 주세요." };
    if (!input.company) return { error: "회사명(소속)을 입력해 주세요." };
    if (!EMAIL.test(input.email)) return { error: "이메일 주소를 확인해 주세요." };
    if (!/^[\d+\-\s()]{8,}$/.test(input.phone)) return { error: "연락처를 확인해 주세요." };
  }

  const wanted = [...new Set(all(form, "group", 20))].map((id) => project.groups!.find((g) => g.id === id)).filter((g): g is ProjectGroup => Boolean(g));
  if (!wanted.length) return { error: "신청할 그룹을 골라 주세요." };
  const pick = project.group_pick ?? 1;
  const mine = (await store.listGroupSignups(mentor.slug)).filter((s) => s.project === project.id && live(s) && teamKey(s.email) === teamKey(input.email));
  if (mine.length + wanted.length > pick) {
    return { error: mine.length ? `이미 ${mine.length}개 그룹에 신청되어 있습니다. 1인당 ${pick}개 그룹까지 신청할 수 있습니다.` : `1인당 ${pick}개 그룹까지 신청할 수 있습니다.` };
  }

  const joined: GroupSignup[] = [];
  let problem = "";
  for (const group of wanted) {
    try {
      joined.push(await store.createGroupSignup({ mentor: mentor.slug, project: project.id, group_id: group.id, ...input }));
    } catch (e) {
      if (e instanceof GroupSignupError) problem = PROBLEM[e.problem](group.name);
      else {
        console.error(e);
        problem = "신청을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.";
      }
      break;
    }
  }
  // 명단 없이 받은 신청: 공개 참가 프로젝트면 참가자 명단에도 넣는다
  if (joined.length && !project.roster?.length) await joinIfOpen(store, project, input);
  const mailed = joined.length ? await sendJoinedMail(store, project, input.name, input.email, joined) : false;
  revalidateMentoring();
  const names = joined.map((s) => project.groups!.find((g) => g.id === s.group_id)?.name ?? "");
  if (joined.length) {
    after(() => pushToMentor(mentor.slug, {
      title: `새 그룹 신청 · ${project.name}`,
      body: `${input.name}${input.company ? ` (${input.company})` : ""} · ${names.join(", ")}`,
      url: `/mentoring/admin?mentor=${mentor.slug}&tab=projects`,
      tag: `group-${project.id}`,
    }));
  }
  return problem ? { error: problem, joined: names, mailed } : { joined: names, mailed };
}

/** 확정 메일 한 통 (신청한 그룹을 모두 담는다) + 신청마다 메일 기록 */
async function sendJoinedMail(store: AnyStore, project: Project, name: string, email: string, signups: GroupSignup[]) {
  const crew = new Map((project.crew ?? []).map((c) => [c.id, c]));
  const groups = signups
    .map((s) => project.groups?.find((g) => g.id === s.group_id))
    .filter((g): g is ProjectGroup => Boolean(g))
    .map((g) => ({
      name: g.name,
      when: project.group_mode === "session" ? groupWhen(g) : "",
      mode: g.mode,
      place: g.place,
      note: g.note,
      mentors: g.mentors.map((id) => crew.get(id)).filter(Boolean).map((c) => `${c!.name}${c!.org ? ` (${c!.org})` : ""}`),
    }));
  let subject: string | false = false;
  try {
    subject = await mailGroupJoined({ mentor: project.mentor, to: email, name, projectName: project.name, groupMode: project.group_mode ?? "team", groups });
  } catch (e) {
    console.error("[mentoring group mail]", e);
  }
  if (!subject) return false;
  const entry: MailLogEntry = { at: new Date().toISOString(), kind: "group", subject };
  for (const s of signups) {
    try {
      await store.updateGroupSignup(s.id, { mail_log: [...(s.mail_log ?? []), entry] }, project.mentor);
    } catch (e) {
      console.error("[mentoring group mail log]", e);
    }
  }
  return true;
}
