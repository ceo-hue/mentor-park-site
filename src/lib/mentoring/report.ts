import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { managementAccess } from "./auth";
import type { Booking, GroupSignup, Project, ProjectManager, SessionPlan } from "./config";
import { projectParticipants } from "./participants";
import { listProjectMaterials, participantKey } from "./participant-storage";
import { getStore } from "./store";

/**
 * 기관 담당자용 진행 현황 보고서.
 * 담당자마다 링크가 따로 있고 (프로젝트 + 담당자 key의 서명), 담당자를 빼거나 링크를 새로 만들면 이전 링크는 열리지 않는다.
 * 보고서에는 이름·회사·아이템과 회차 상태만 보이고, 연락처·메모는 보이지 않는다.
 * 자료는 멘토가 보고 메일에 골라 넣은 것만, 파일마다 서명한 내려받기 링크로 보낸다.
 */

const local = globalThis as typeof globalThis & { onairReportLinkKey?: Buffer };
const validProject = (id: string) => /^[a-z0-9_-]{1,40}$/i.test(id);

export const newManagerKey = () => randomBytes(18).toString("base64url");

function sign(parts: string[]) {
  const secret = process.env.MENTOR_LOGIN_SECRET || process.env.ADMIN_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  return createHmac("sha256", secret || (local.onairReportLinkKey ??= randomBytes(32)))
    .update(JSON.stringify(parts))
    .digest("base64url");
}
const reportToken = (project: Pick<Project, "id" | "mentor">, manager: Pick<ProjectManager, "key">) => sign(["project-report", project.mentor, project.id, manager.key]);
/** 자료 하나의 서명: 그 담당자 · 그 파일에만 맞는다. 담당자를 빼거나 링크를 새로 만들면 함께 막힌다 */
const fileToken = (project: Pick<Project, "id" | "mentor">, manager: Pick<ProjectManager, "key">, file: string) => sign(["report-file", project.mentor, project.id, manager.key, file]);
const sameToken = (incoming: string, expected: string) => /^[A-Za-z0-9_-]{43}$/.test(incoming) && timingSafeEqual(Buffer.from(incoming), Buffer.from(expected));

export const reportPath = (project: Pick<Project, "id" | "mentor">, manager: Pick<ProjectManager, "key">) =>
  `/mentoring/report/${project.id}/${reportToken(project, manager)}`;

/** 담당자용 자료 내려받기 주소 */
export const reportFilePath = (project: Pick<Project, "id" | "mentor">, manager: Pick<ProjectManager, "key">, file: string) =>
  `${reportPath(project, manager)}/${file}/${fileToken(project, manager, file)}`;

/** 자료 링크 확인: 보고서 서명과 파일 서명이 모두 그 담당자의 것이어야 한다 */
export async function reportFileAccess(id: string, token: string, file: string, sig: string) {
  if (!validProject(id)) return null;
  const project = await getStore()?.getProject(id);
  if (!project) return null;
  const manager = (project.managers ?? []).find((m) => m.key && sameToken(token, reportToken(project, m)));
  return manager && sameToken(sig, fileToken(project, manager, file)) ? project : null;
}

export type ReportFileGroup = { name: string; company: string; files: { id: string; name: string; size: number; url?: string }[] };

/** 참가자별 자료 목록. ids를 주면 그 자료만, manager와 site를 주면 담당자용 내려받기 주소를 붙인다 */
export async function reportFiles(project: Project, bookings: Booking[], opts: { ids?: string[]; manager?: ProjectManager; site?: string } = {}): Promise<ReportFileGroup[]> {
  const pick = opts.ids ? new Set(opts.ids) : null;
  const materials = (await listProjectMaterials(project.id)).filter((m) => !pick || pick.has(m.id));
  if (!materials.length) return [];
  return projectParticipants(project, bookings)
    .map((person) => {
      const key = participantKey(person.email);
      return {
        name: person.name,
        company: person.company,
        files: materials
          .filter((m) => m.participant_key === key)
          .map((m) => ({ id: m.id, name: m.name, size: m.size, ...(opts.manager && opts.site ? { url: `${opts.site}${reportFilePath(project, opts.manager, m.id)}` } : {}) })),
      };
    })
    .filter((group) => group.files.length > 0);
}

/** 보고서 링크 확인. 멘토·관리자는 token "preview"로 미리 볼 수 있다 */
export async function reportAccess(id: string, token: string): Promise<{ project: Project; bookings: Booking[]; signups: GroupSignup[]; manager: ProjectManager | null } | null> {
  if (!validProject(id)) return null;
  const store = getStore();
  const project = await store?.getProject(id);
  if (!store || !project) return null;
  let manager: ProjectManager | null = null;
  if (token === "preview") {
    const access = await managementAccess();
    if (!access || (access.role === "mentor" && access.mentor.slug !== project.mentor)) return null;
  } else {
    manager = (project.managers ?? []).find((m) => m.key && sameToken(token, reportToken(project, m))) ?? null;
    if (!manager) return null;
  }
  const [bookings, signups] = await Promise.all([store.listBookings(project.mentor), store.listGroupSignups(project.mentor)]);
  return { project, bookings, signups, manager };
}

/** group: 그룹 회차에서 신청한 팀·그룹 이름 (그룹 회차는 날짜가 지나면 완료) */
export type ReportSession = { no: number; state: "none" | "requested" | "confirmed" | "done"; date?: string; hour?: number; group?: string };
export type ReportRow = { name: string; company: string; item: string; sessions: ReportSession[] };
export type ProjectReport = {
  name: string;
  mentor: string;
  sessions: number;
  status: Project["status"];
  plan: SessionPlan[];
  rows: ReportRow[];
  totals: { teams: number; slots: number; booked: number; confirmed: number; done: number; started: number };
};

export function buildReport(project: Project, bookings: Booking[], signups: GroupSignup[] = []): ProjectReport {
  const rows: ReportRow[] = projectParticipants(project, bookings, signups).map((person) => ({
    name: person.name,
    company: person.company,
    item: person.item,
    sessions: Array.from({ length: project.sessions }, (_, i): ReportSession => {
      const round = person.rounds.find((r) => r.session_no === i + 1);
      if (!round) return { no: i + 1, state: "none" };
      const state = round.session_done ? "done" : round.status === "confirmed" ? "confirmed" : "requested";
      if (round.group) return { no: i + 1, state, group: round.group, ...(round.date ? { date: round.date } : {}), ...(round.hour >= 0 ? { hour: round.hour } : {}) };
      return { no: i + 1, state, date: round.date, hour: round.hour };
    }),
  }));
  const all = rows.flatMap((r) => r.sessions);
  return {
    name: project.name,
    mentor: project.mentor,
    sessions: project.sessions,
    status: project.status,
    plan: [...(project.plan ?? [])].sort((a, b) => a.no - b.no),
    rows,
    totals: {
      teams: rows.length,
      slots: all.length,
      booked: all.filter((s) => s.state !== "none").length,
      confirmed: all.filter((s) => s.state === "confirmed" || s.state === "done").length,
      done: all.filter((s) => s.state === "done").length,
      started: rows.filter((r) => r.sessions.some((s) => s.state !== "none")).length,
    },
  };
}

export const SESSION_STATE_LABEL: Record<ReportSession["state"], string> = { none: "미신청", requested: "신청 대기", confirmed: "예정", done: "완료" };
export const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);
