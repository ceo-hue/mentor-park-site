"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { findMentor } from "@/content/mentors";
import { managerCall, teamKey, type ProjectManager } from "@/lib/mentoring/config";
import { mailEnabled, mailReport } from "@/lib/mentoring/mail";
import { managedParticipantProject } from "@/lib/mentoring/participant-access";
import { buildReport, newManagerKey, reportPath } from "@/lib/mentoring/report";
import { parseSendAt, whenLabel } from "@/lib/mentoring/mailQueue";
import { getStore } from "@/lib/mentoring/store";
import { randomUUID } from "node:crypto";

type Result = { error?: string; ok?: boolean; scheduled?: string };
const accessError = "권한이 없거나 프로젝트를 찾지 못했습니다.";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_MANAGERS = 10;

async function origin() {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "onairplanet.com";
  return `${h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https")}://${host}`;
}

/** 멘토 관리: 기관 담당자 명단 저장. 같은 이메일은 기존 링크를 그대로 쓴다 */
export async function saveManagers(_prev: Result, form: FormData): Promise<Result> {
  const context = await managedParticipantProject(String(form.get("id") ?? ""));
  if (!context) return { error: accessError };
  const { store, project } = context;
  const names = form.getAll("name").map((v) => String(v).trim().slice(0, 40));
  const orgs = form.getAll("org").map((v) => String(v).trim().slice(0, 80));
  const titles = form.getAll("title").map((v) => String(v).trim().slice(0, 30));
  const emails = form.getAll("email").map((v) => String(v).trim().slice(0, 120));
  const previous = new Map((project.managers ?? []).map((m) => [teamKey(m.email), m]));
  const managers: ProjectManager[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < names.length; i++) {
    if (!names[i] && !emails[i]) continue;
    if (!names[i] || !EMAIL.test(emails[i] ?? "")) return { error: `${i + 1}번째 담당자의 이름과 이메일을 확인해 주세요.` };
    const key = teamKey(emails[i]);
    if (seen.has(key)) return { error: `${emails[i]} 이메일이 두 번 들어 있습니다.` };
    seen.add(key);
    managers.push({ name: names[i], email: emails[i], ...(titles[i] ? { title: titles[i] } : {}), ...(orgs[i] ? { org: orgs[i] } : {}), key: previous.get(key)?.key ?? newManagerKey() });
  }
  if (managers.length > MAX_MANAGERS) return { error: `담당자는 ${MAX_MANAGERS}명까지 넣을 수 있습니다.` };
  try {
    await store.updateProject(project.id, { managers: managers.length ? managers : null }, project.mentor);
  } catch (error) {
    console.error(error);
    return { error: "담당자를 저장하지 못했습니다. 데이터베이스에 담당자 열이 있는지 확인해 주세요." };
  }
  revalidatePath("/mentoring/admin");
  return { ok: true };
}

/** 멘토 관리: 담당자 링크를 새로 만든다 (이전 링크는 더 이상 열리지 않는다) */
export async function renewManagerLink(id: string, email: string): Promise<Result> {
  const context = await managedParticipantProject(id);
  if (!context) return { error: accessError };
  const { store, project } = context;
  const managers = project.managers ?? [];
  if (!managers.some((m) => teamKey(m.email) === teamKey(email))) return { error: "담당자를 찾지 못했습니다." };
  await store.updateProject(project.id, { managers: managers.map((m) => (teamKey(m.email) === teamKey(email) ? { ...m, key: newManagerKey() } : m)) }, project.mentor);
  revalidatePath("/mentoring/admin");
  return { ok: true };
}

/** 멘토 관리: 진행 현황 보고 메일. test면 멘토 본인에게 같은 메일을 보낸다. sendAt이면 그 시각의 현황으로 보내도록 예약 */
export async function sendReport(id: string, email: string, note: string, test: boolean, sendAt?: string): Promise<Result> {
  const context = await managedParticipantProject(id);
  if (!context) return { error: accessError };
  if (!mailEnabled()) return { error: "이 서버에 메일 발송 설정이 필요합니다." };
  const { store, project } = context;
  const manager = (project.managers ?? []).find((m) => teamKey(m.email) === teamKey(email));
  if (!manager) return { error: "담당자를 찾지 못했습니다." };
  const memo = typeof note === "string" ? note.trim().slice(0, 2000) : "";
  const to = test ? findMentor(project.mentor)?.email : manager.email;
  if (!to) return { error: "보낼 이메일 주소가 없습니다." };
  const when = test ? { at: null } : parseSendAt(sendAt);
  if (when.error) return { error: when.error };
  if (when.at) {
    try {
      await getStore()!.enqueueMail({
        id: randomUUID(),
        mentor: project.mentor,
        source: "report",
        label: `${managerCall(manager)} · ${project.name}`,
        to_email: manager.email,
        subject: `${project.name} 멘토링 진행 현황`,
        html: "",
        attachments: [],
        reply_to: findMentor(project.mentor)?.email ?? "",
        send_at: when.at,
        effects: [],
        job: { t: "report", project: project.id, email: manager.email, note: memo },
        dedupe: null,
        batch: null,
      });
    } catch (e) {
      console.error(e);
      return { error: "예약하지 못했습니다. 잠시 후 다시 시도해 주세요." };
    }
    revalidatePath("/mentoring/admin");
    return { ok: true, scheduled: whenLabel(when.at) };
  }
  const report = buildReport(project, await store.listBookings(project.mentor));
  const asOf = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());
  const sent = await mailReport({
    mentor: project.mentor,
    to,
    managerCall: managerCall(manager),
    asOf,
    note: memo,
    url: `${await origin()}${reportPath(project, manager)}`,
    report,
  });
  return sent ? { ok: true } : { error: "메일을 보내지 못했습니다. 발송 설정을 확인해 주세요." };
}
