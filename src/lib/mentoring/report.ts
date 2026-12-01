import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { managementAccess } from "./auth";
import type { Booking, Project, ProjectManager, SessionPlan } from "./config";
import { projectParticipants } from "./participants";
import { getStore } from "./store";

/**
 * 기관 담당자용 진행 현황 보고서.
 * 담당자마다 링크가 따로 있고 (프로젝트 + 담당자 key의 서명), 담당자를 빼거나 링크를 새로 만들면 이전 링크는 열리지 않는다.
 * 보고서에는 이름·회사·아이템과 회차 상태만 보이고, 연락처·메모·자료는 보이지 않는다.
 */

const local = globalThis as typeof globalThis & { onairReportLinkKey?: Buffer };
const validProject = (id: string) => /^[a-z0-9_-]{1,40}$/i.test(id);

export const newManagerKey = () => randomBytes(18).toString("base64url");

function reportToken(project: Pick<Project, "id" | "mentor">, manager: Pick<ProjectManager, "key">) {
  const secret = process.env.MENTOR_LOGIN_SECRET || process.env.ADMIN_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  return createHmac("sha256", secret || (local.onairReportLinkKey ??= randomBytes(32)))
    .update(JSON.stringify(["project-report", project.mentor, project.id, manager.key]))
    .digest("base64url");
}

export const reportPath = (project: Pick<Project, "id" | "mentor">, manager: Pick<ProjectManager, "key">) =>
  `/mentoring/report/${project.id}/${reportToken(project, manager)}`;

/** 보고서 링크 확인. 멘토·관리자는 token "preview"로 미리 볼 수 있다 */
export async function reportAccess(id: string, token: string): Promise<{ project: Project; bookings: Booking[]; manager: ProjectManager | null } | null> {
  if (!validProject(id)) return null;
  const store = getStore();
  const project = await store?.getProject(id);
  if (!store || !project) return null;
  let manager: ProjectManager | null = null;
  if (token === "preview") {
    const access = await managementAccess();
    if (!access || (access.role === "mentor" && access.mentor.slug !== project.mentor)) return null;
  } else {
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
    const incoming = Buffer.from(token);
    manager = (project.managers ?? []).find((m) => m.key && timingSafeEqual(incoming, Buffer.from(reportToken(project, m)))) ?? null;
    if (!manager) return null;
  }
  return { project, bookings: await store.listBookings(project.mentor), manager };
}

export type ReportSession = { no: number; state: "none" | "requested" | "confirmed" | "done"; date?: string; hour?: number };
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

export function buildReport(project: Project, bookings: Booking[]): ProjectReport {
  const rows: ReportRow[] = projectParticipants(project, bookings).map((person) => ({
    name: person.name,
    company: person.company,
    item: person.item,
    sessions: Array.from({ length: project.sessions }, (_, i): ReportSession => {
      const round = person.rounds.find((r) => r.session_no === i + 1);
      if (!round) return { no: i + 1, state: "none" };
      const state = round.session_done ? "done" : round.status === "confirmed" ? "confirmed" : "requested";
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
