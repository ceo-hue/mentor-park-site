import { joinModeOf, teamKey, type Project, type RosterEntry } from "./config";
import type { AnyStore } from "./store";

/**
 * 공개 참가: 참가자를 프로젝트 명단에 넣는다.
 * 공개 참가 신청, 명단 없는 프로젝트의 신청·그룹 신청, 내 멘토링의 프로젝트 참가가 함께 쓴다.
 */

export const ROSTER_MAX = 200;
export type JoinPerson = { name: string; email: string; phone: string; company?: string; item?: string };
export type JoinResult = { ok: true; index: number; added: boolean } | { ok: false; reason: "closed" | "full" | "missing" };

/** 명단 없이 받은 신청(1:1 예약·그룹 신청)의 신청자. 먼저 신청한 순서로, 이메일 하나에 한 줄 */
async function earlierApplicants(store: AnyStore, project: Project): Promise<RosterEntry[]> {
  const [bookings, signups] = await Promise.all([
    store.listBookings(project.mentor),
    project.groups?.length ? store.listGroupSignups(project.mentor).catch(() => []) : Promise.resolve([]),
  ]);
  const people = [
    ...bookings.filter((b) => b.project === project.id && (b.status === "requested" || b.status === "confirmed")).map((b) => ({ at: b.created_at, name: b.name, email: b.email, phone: b.phone, company: b.org, item: "" })),
    ...signups.filter((g) => g.project === project.id && g.status === "confirmed").map((g) => ({ at: g.created_at, name: g.name, email: g.email, phone: g.phone, company: g.company, item: g.item })),
  ].sort((a, b) => String(a.at).localeCompare(String(b.at)));
  const seen = new Set<string>();
  const out: RosterEntry[] = [];
  for (const p of people) {
    const k = teamKey(p.email);
    if (!p.name || !k || seen.has(k)) continue;
    seen.add(k);
    out.push({ name: p.name, email: p.email, phone: p.phone ?? "", ...(p.company ? { company: p.company } : {}), ...(p.item ? { item: p.item } : {}), self: true, ...(p.at ? { joined_at: p.at } : {}) });
  }
  return out.slice(0, ROSTER_MAX);
}

/** 이미 명단에 있으면 그 자리, 없으면 공개 참가일 때만 끝에 더한다 */
export async function joinRoster(store: AnyStore, projectId: string, person: JoinPerson): Promise<JoinResult> {
  // 방금 다른 사람이 등록했을 수 있으니 저장 직전에 다시 읽는다
  const project = await store.getProject(projectId);
  if (!project) return { ok: false, reason: "missing" };
  // 명단이 비어 있던 프로젝트는 지금까지 신청한 사람들부터 명단에 옮겨 담는다 (명단이 생기면 시트가 이름 고르기로 바뀌므로)
  const roster = project.roster?.length ? project.roster : joinModeOf(project) === "open" ? await earlierApplicants(store, project) : [];
  const key = teamKey(person.email);
  const at = roster.findIndex((r) => teamKey(r.email) === key);
  if (at >= 0) {
    if (!project.roster?.length) await store.updateProject(project.id, { roster, join_mode: "open" }, project.mentor);
    return { ok: true, index: at, added: false };
  }
  if (joinModeOf(project) !== "open") return { ok: false, reason: "closed" };
  if (roster.length >= ROSTER_MAX) return { ok: false, reason: "full" };
  const entry: RosterEntry = {
    name: person.name,
    email: person.email.trim(),
    phone: person.phone,
    ...(person.company ? { company: person.company } : {}),
    ...(person.item ? { item: person.item } : {}),
    self: true,
    joined_at: new Date().toISOString(),
  };
  // 공개 참가로 명단이 생기면 다음부터도 공개 참가로 남도록 참가 방식을 적어 둔다
  await store.updateProject(project.id, { roster: [...roster, entry], join_mode: "open" }, project.mentor);
  return { ok: true, index: roster.length, added: true };
}

/** 명단에 있는 사람인지 (명단 전용 프로젝트의 신청을 막을 때) */
export const onRoster = (project: Pick<Project, "roster">, email: string) => (project.roster ?? []).some((r) => teamKey(r.email) === teamKey(email));

export const JOIN_CLOSED = "이 프로젝트는 명단에 있는 분만 신청할 수 있습니다. 담당 멘토에게 명단 추가를 요청해 주세요.";
export const JOIN_FULL = `명단이 가득 찼습니다(최대 ${ROSTER_MAX}명). 담당 멘토에게 문의해 주세요.`;

/** 공개 참가 프로젝트에 신청이 들어오면 명단에도 넣는다. 신청은 이미 저장됐으니 실패해도 신청을 막지 않는다 */
export async function joinIfOpen(store: AnyStore, project: Project | null | undefined, person: JoinPerson) {
  if (!project || joinModeOf(project) !== "open") return;
  try {
    const r = await joinRoster(store, project.id, person);
    if (!r.ok && r.reason === "full") console.warn("[mentoring roster] full", project.id);
  } catch (e) {
    console.error("[mentoring roster join]", e);
  }
}

/** 명단 전용 프로젝트에 명단 밖 이메일이 신청하는지 */
export const outsideRoster = (project: Project | null | undefined, email: string) =>
  Boolean(project && joinModeOf(project) === "roster" && project.roster?.length && !onRoster(project, email));
