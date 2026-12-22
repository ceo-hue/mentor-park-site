"use server";

import { optionalIssue } from "@/lib/legal";

import { randomBytes } from "node:crypto";
import { after } from "next/server";
import { pushToMentor } from "@/lib/mentoring/push";
import { findMentor } from "@/content/mentors";
import { accessKey, hasScheduleAccess } from "@/lib/mentoring/access";
import { managementAccess } from "@/lib/mentoring/auth";
import {
  groupSections,
  usesRoundKinds,
  groupWhen,
  hasGroups,
  MAX_GROUPS,
  teamKey,
  type GroupSignup,
  type MailLogEntry,
  type Project,
  type ProjectGroup,
  type ProjectMentor,
} from "@/lib/mentoring/config";
import { mailGroupChanged, mailGroupJoined } from "@/lib/mentoring/mail";
import { groupDiff, groupView, type GroupChange } from "@/lib/mentoring/groupChange";
import { getStore, GroupSignupError, type AnyStore, type GroupSignupProblem } from "@/lib/mentoring/store";
import { str, type FormState } from "@/lib/mentoring/form";
import { revalidateMentoring } from "@/lib/mentoring/site";
import { managedProject } from "./action-helpers";
import { joinIfOpen } from "@/lib/mentoring/roster-join";
import { readGroups, readPlan } from "@/lib/mentoring/settings-form";

/** 그룹 멘토링: 멘토진·그룹 설정 (멘토 관리)과 그룹 신청 (멘티) */

const all = (f: FormData, k: string, max = 200) => f.getAll(k).map((v) => String(v).trim().slice(0, max));
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ID = /^[a-z0-9]{3,16}$/;
const newId = (prefix: string) => `${prefix}${randomBytes(4).toString("hex")}`;

const live = (s: GroupSignup) => s.status === "confirmed";
const PROBLEM: Record<GroupSignupProblem, (group: string) => string> = {
  full: (g) => `${g}은(는) 방금 정원이 찼습니다. 다른 그룹을 골라 주세요.`,
  dup: (g) => `이미 ${g}에 신청되어 있습니다.`,
  limit: () => "신청할 수 있는 그룹 수를 넘었습니다.",
  missing: (g) => `${g}을(를) 찾지 못했습니다. 페이지를 새로 고쳐 주세요.`,
};

/** 저장 결과: 변경 안내 메일을 보낼 사람 수. mailFailed: 저장은 됐지만 안내 메일을 준비하지 못했다 */
export type SaveState = FormState & { notified?: number; mailFailed?: boolean };

/** 저장한 뒤 안내 메일: 메일 준비가 실패해도 저장은 이미 끝났으므로 '저장 실패'로 알리지 않는다 */
async function notifyAfterSave(form: FormData, run: () => Promise<number>): Promise<SaveState> {
  if (form.get("notify") !== "on") return { ok: true };
  try {
    return { ok: true, notified: await run() };
  } catch (e) {
    console.error("[mentoring group change mail]", e);
    return { ok: true, mailFailed: true };
  }
}

/* ---------- 변경 안내 메일 ---------- */

/** 메일·신청 페이지에 보이는 그룹 정보 (확정 메일과 같은 모양) */
function groupInfo(project: Pick<Project, "group_mode" | "crew">, g: ProjectGroup) {
  const crew = new Map((project.crew ?? []).map((c) => [c.id, c]));
  return {
    name: g.name,
    when: project.group_mode === "session" || g.round ? groupWhen(g) : "",
    mode: g.mode,
    place: g.place,
    note: g.note,
    mentors: g.mentors.map((id) => crew.get(id)).filter(Boolean).map((c) => `${c!.name}${c!.org ? ` (${c!.org})` : ""}`),
  };
}

/** 저장 전·후를 비교해 신청자가 있는 그룹에서 바뀐 것을 찾고, 사람마다 한 통씩 보낸다 (저장 응답 뒤에 보낸다). 보낼 사람 수를 돌려준다 */
async function notifyGroupChanges(store: AnyStore, before: Project, next: Pick<Project, "name" | "group_mode" | "crew" | "groups">) {
  const changed = new Map<string, { group: ReturnType<typeof groupInfo>; changes: GroupChange[] }>();
  for (const old of before.groups ?? []) {
    const now = next.groups?.find((g) => g.id === old.id);
    if (!now) continue;
    const changes = groupDiff(groupView(old, before.crew ?? []), groupView(now, next.crew ?? []));
    if (changes.length) changed.set(old.id, { group: groupInfo(next, now), changes });
  }
  if (!changed.size) return 0;
  const signups = (await store.listGroupSignups(before.mentor)).filter((s) => s.project === before.id && live(s) && changed.has(s.group_id));
  const people = new Map<string, GroupSignup[]>();
  for (const s of signups) people.set(s.email.trim().toLowerCase(), [...(people.get(s.email.trim().toLowerCase()) ?? []), s]);
  after(async () => {
    for (const list of people.values()) {
      const first = list[0];
      try {
        const subject = await mailGroupChanged({ mentor: before.mentor, to: first.email, name: first.name, projectName: next.name, groups: list.map((s) => changed.get(s.group_id)!) });
        if (!subject) continue;
        const entry: MailLogEntry = { at: new Date().toISOString(), kind: "group_changed", subject, note: [...new Set(list.flatMap((s) => changed.get(s.group_id)!.changes.map((c) => c.label)))].join(", ") };
        for (const s of list) await store.updateGroupSignup(s.id, { mail_log: [...(s.mail_log ?? []), entry] }, before.mentor);
      } catch (e) {
        console.error("[mentoring group change mail]", e);
      }
    }
  });
  return people.size;
}

/* ---------- 멘토 관리: 멘토링 멘토단 ---------- */

/** 멘토링 멘토단 저장. 뺀 멘토는 그룹 배정에서도 빠진다 */
export async function saveCrew(_prev: SaveState, form: FormData): Promise<SaveState> {
  const found = await managedProject(str(form, "id", 40));
  if (!found) return { error: "권한이 없거나 멘토링을 찾지 못했습니다." };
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
  return notifyAfterSave(form, () => notifyGroupChanges(store, project, { ...project, crew, groups: groups ?? project.groups }));
}

/* ---------- 멘토 관리: 그룹 설정 ---------- */

/**
 * 멘토링 설정 저장 (멘토링 정보 탭 하나로): 이름·소개 · 회차 계획(회차마다 1:1 | 그룹, 그룹이면 팀으로 | 시간대 그룹) · 팀·시간대 그룹 · 신청 방법.
 * 1:1을 받는지(one_on_one)와 그룹 방식(group_mode)은 회차 계획에서 정해진다.
 * keep_groups=1: 예전 방식(1:1 + 그룹)으로 만든 멘토링을 아직 회차별로 나누지 않았을 때, 그룹 설정을 그대로 둔다
 */
export async function saveProjectSettings(_prev: SaveState, form: FormData): Promise<SaveState> {
  const found = await managedProject(str(form, "id", 40));
  if (!found) return { error: "권한이 없거나 멘토링을 찾지 못했습니다." };
  const { store, project, scope } = found;
  const name = str(form, "name", 60);
  if (!name) return { error: "멘토링 이름을 입력해 주세요." };
  const intro = String(form.get("intro") ?? "").trim().slice(0, 2000);

  const read = readPlan(form, project.sessions);
  if (read.error !== undefined) return { error: read.error };
  const plan = read.plan;
  const readG = readGroups(form, { sessions: project.sessions, crew: new Set((project.crew ?? []).map((c) => c.id)), newId: () => newId("g") });
  if (readG.error !== undefined) return { error: readG.error };
  const groups = readG.groups;
  if (groups.length > MAX_GROUPS) return { error: `그룹은 ${MAX_GROUPS}개까지 만들 수 있습니다.` };

  const groupRounds = plan.filter((p) => p.kind === "group");
  const teamRounds = groupRounds.filter((p) => p.group_type !== "slot");
  const slotRounds = groupRounds.filter((p) => p.group_type === "slot");
  const keep = form.get("keep_groups") === "1" && !groupRounds.length;
  const oneOnOne = keep ? project.one_on_one !== false : groupRounds.length < project.sessions;
  const groupMode = keep ? (project.group_mode ?? null) : teamRounds.length ? "team" : slotRounds.length ? "session" : null;
  if (!keep) {
    if (teamRounds.length && !groups.some((g) => !g.round)) return { error: `${teamRounds.map((p) => p.no).join("·")}회차를 팀으로 진행합니다. 팀을 하나 이상 만들어 주세요.` };
    for (const r of slotRounds) if (!groups.some((g) => g.round === r.no)) return { error: `${r.no}회차 시간대 그룹을 하나 이상 만들어 주세요.` };
  }
  const pick = Number(form.get("group_pick") ?? 1);
  if (!Number.isInteger(pick) || pick < 1 || pick > 20) return { error: "1인당 신청 팀 수를 1~20으로 정해 주세요." };

  const signups = (await store.listGroupSignups(project.mentor)).filter((s) => s.project === project.id && live(s));
  for (const old of project.groups ?? []) {
    const taken = signups.filter((s) => s.group_id === old.id).length;
    if (!taken) continue;
    const next = groups.find((g) => g.id === old.id);
    if (!next || !groupMode) return { error: `${old.name}에 신청한 ${taken}명이 있어 지우거나 그룹 회차를 없앨 수 없습니다. 먼저 신청을 취소하거나 다른 그룹으로 옮겨 주세요.` };
    if (next.capacity < taken) return { error: `${next.name}에 이미 ${taken}명이 신청해 정원을 ${taken}명보다 줄일 수 없습니다.` };
  }

  try {
    await store.updateProject(project.id, {
      name,
      intro,
      plan: plan.length ? plan : null,
      instant: form.get("instant") === "on",
      one_on_one: oneOnOne,
      group_mode: groupMode,
      groups: groups.length ? groups : null,
      group_pick: pick,
    }, scope);
  } catch (e) {
    console.error(e);
    return { error: "저장하지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }
  revalidateMentoring();
  return notifyAfterSave(form, () => notifyGroupChanges(store, project, { name, group_mode: groupMode, crew: project.crew, groups: groups.length ? groups : null }));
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
  if (!found) return { error: "권한이 없거나 멘토링을 찾지 못했습니다." };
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
    const optionalError = optionalIssue(form,"group");
    if (optionalError) return optionalError;
    input = { name: str(form, "name", 40), email: str(form, "email", 120), phone: str(form, "phone", 30), company: str(form, "company", 120), item: str(form, "item", 120) };
    if (!input.name) return { error: "이름을 입력해 주세요." };
    if (!input.company) return { error: "회사명(소속)을 입력해 주세요." };
    if (!EMAIL.test(input.email)) return { error: "이메일 주소를 확인해 주세요." };
    if (!/^[\d+\-\s()]{8,}$/.test(input.phone)) return { error: "연락처를 확인해 주세요." };
  }

  const wanted = [...new Set(all(form, "group", 20))].map((id) => project.groups!.find((g) => g.id === id)).filter((g): g is ProjectGroup => Boolean(g));
  if (!wanted.length) return { error: "신청할 그룹을 골라 주세요." };
  const mine = (await store.listGroupSignups(mentor.slug)).filter((s) => s.project === project.id && live(s) && teamKey(s.email) === teamKey(input.email));
  // 묶음마다 한도: 팀은 1인당 group_pick개, 회차 시간대 그룹은 회차마다 하나
  const sections = groupSections(project);
  for (const g of wanted) if (!sections.some((x) => x.groupIds.includes(g.id))) return { error: "신청 페이지를 다시 열어 주세요." };
  for (const sec of sections) {
    const had = mine.filter((s) => sec.groupIds.includes(s.group_id)).length;
    const add = wanted.filter((g) => sec.groupIds.includes(g.id)).length;
    if (!add || had + add <= sec.pick) continue;
    const where = sec.round ? `${sec.round}회차는 그룹 하나만` : `1인당 ${sec.pick}개 ${sec.word}까지`;
    return { error: had ? `이미 ${had}개 ${sec.word}에 신청되어 있습니다. ${where} 신청할 수 있습니다.` : `${where} 신청할 수 있습니다.` };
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
  // 명단 없이 받은 신청: 공개 참가 멘토링면 참가자 명단에도 넣는다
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
  const picked = signups.map((s) => project.groups?.find((g) => g.id === s.group_id)).filter((g): g is ProjectGroup => Boolean(g));
  const groups = picked.map((g) => ({
      name: g.name,
      when: project.group_mode === "session" || g.round ? groupWhen(g) : "",
      mode: g.mode,
      place: g.place,
      note: g.note,
      mentors: g.mentors.map((id) => crew.get(id)).filter(Boolean).map((c) => `${c!.name}${c!.org ? ` (${c!.org})` : ""}`),
    }));
  let subject: string | false = false;
  try {
    subject = await mailGroupJoined({ mentor: project.mentor, to: email, name, projectName: project.name, groupMode: usesRoundKinds(project) ? (picked.every((g) => g.round) ? "session" : "team") : project.group_mode ?? "team", groups });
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
