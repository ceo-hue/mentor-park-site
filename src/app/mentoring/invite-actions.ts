"use server";

import { revalidatePath } from "next/cache";
import { getStore } from "@/lib/mentoring/store";
import { buildFilesMail, buildInvite, mailEnabled, mailFiles, mailInvite, maybeSchedule } from "@/lib/mentoring/mail";
import { parseSendAt, whenLabel } from "@/lib/mentoring/mailQueue";
import { randomUUID } from "node:crypto";
import QRCode from "qrcode";
import { managementAccess } from "@/lib/mentoring/auth";
import { mentorSheetPath } from "@/lib/mentoring/access";
import { findMentor } from "@/content/mentors";
import { str } from "@/lib/mentoring/form";
import { siteUrl } from "@/lib/mentoring/site";
import { mailPasswordOf } from "./action-helpers";
import { isGroupRound, type Project } from "@/lib/mentoring/config";
import { ROUND_BODY_MAX, ROUND_SUBJECT_MAX, type RoundText } from "@/lib/mentoring/roundNotice";
import { readDocuments } from "@/lib/mentoring/document-storage";
import { documentLinkToken, documentLinkUntil, INVITE_DOCUMENT_LINK_DAYS } from "@/lib/mentoring/document-links";
import { MAX_INVITE_DOCUMENTS } from "@/lib/mentoring/documents";
import { listParticipantMaterials } from "@/lib/mentoring/participant-storage";
import { participantSharePath } from "@/lib/mentoring/participant-access";

/** 자료함에서 고른 자료 → 메일의 다운로드 버튼 (첨부하지 않아 메일이 가볍다). 기한은 보내는 날부터 90일 */
async function inviteFiles(mentor: string, form: FormData, site: string, from: Date): Promise<{ files?: { name: string; size: number; url: string }[]; until?: string; error?: string }> {
  const ids = [...new Set(form.getAll("doc").map(String))].slice(0, MAX_INVITE_DOCUMENTS);
  if (!ids.length) return {};
  const found = await readDocuments(mentor, ids).catch((e) => {
    console.error("[invite docs read]", e);
    return null;
  });
  if (!found) return { error: "자료함의 자료를 불러오지 못했습니다. 잠시 후 다시 해 주세요." };
  if (!found.length) return { error: "고른 자료를 찾지 못했습니다. 설정 → 자료함에서 확인해 주세요." };
  const until = documentLinkUntil(from, INVITE_DOCUMENT_LINK_DAYS);
  return { until, files: found.map(({ doc }) => ({ name: doc.name, size: doc.size, url: `${site}/mentoring/documents/${documentLinkToken({ mentor, id: doc.id, contact: "", until })}` })) };
}

/** 회차 시작 안내에서 멘토가 고친 제목·본문 */
function roundTextOf(form: FormData): RoundText {
  return {
    subject: String(form.get("subject") ?? "").replace(/\s+/g, " ").trim().slice(0, ROUND_SUBJECT_MAX),
    body: String(form.get("body") ?? "").replace(/\r\n/g, "\n").trim().slice(0, ROUND_BODY_MAX),
  };
}

/** 멘토 관리: 명단 참가자에게 신청 안내 메일 */

export type InviteState = { error?: string; sent?: string[]; failed?: string[]; test?: boolean; scheduled?: string };

/** 메일의 회차 카드: 운영 계획이 있으면 그대로, 없으면 회차 수만큼 '1:1 멘토링' */
function sessionCards(project: Project) {
  const md = (d: string) => `${Number(d.slice(5, 7))}. ${Number(d.slice(8))}.`;
  const plan = [...(project.plan ?? [])].sort((a, b) => a.no - b.no);
  return plan.length
    ? plan.map((p) => ({
        no: p.no,
        mode: p.mode,
        modes: p.modes ?? null,
        title: p.title,
        place: p.place ?? null,
        note: p.note ?? null,
        group: isGroupRound(p) ? (p.group_type === "slot" ? "신청 화면에서 이 회차의 시간대 그룹 하나를 고릅니다." : "신청 화면에서 고른 팀으로 함께 진행합니다.") : null,
        period: p.from && p.until ? (p.from === p.until ? md(p.from) : `${md(p.from)} ~ ${md(p.until)}`) : p.until ? `${md(p.until)}까지` : p.from ? `${md(p.from)}부터` : "",
      }))
    : Array.from({ length: project.sessions }, (_, i) => ({ no: i + 1, mode: "in_person" as const, title: "1:1 멘토링", period: "" }));
}

/** 회차 시작 안내: 2회차부터 프로젝트 회차 수까지만. 아니면 처음 안내(전체 회차) */
function roundOf(form: FormData, sessions: number) {
  const n = Number(form.get("round"));
  return Number.isInteger(n) && n >= 2 && n <= sessions ? n : undefined;
}

/** 멘토 관리: 명단 참가자에게 신청 안내 메일 (링크·QR·비밀번호). test면 멘토 본인에게 한 통만 */
export async function sendInvites(_prev: InviteState, form: FormData): Promise<InviteState> {
  const access = await managementAccess();
  const store = getStore();
  if (!access || !store) return { error: "권한이 없습니다. 다시 로그인해 주세요." };
  if (!mailEnabled()) return { error: "메일 발송이 아직 설정되지 않았습니다. 'Gmail로 쓰기'를 이용하거나 Gmail 앱 비밀번호를 등록해 주세요." };

  const scope = access.role === "mentor" ? access.mentor.slug : undefined;
  const project = (await store.listProjects(scope)).find((x) => x.id === str(form, "project", 40));
  if (!project?.roster?.length) return { error: "프로젝트를 찾지 못했습니다." };
  const mentor = findMentor(project.mentor);
  if (!mentor) return { error: "멘토를 찾지 못했습니다." };

  const password = await mailPasswordOf(project);

  const picked = form.getAll("to").map(Number).filter((i) => project.roster![i]);
  if (!picked.length) return { error: "받을 사람을 한 명 이상 골라 주세요." };
  const test = form.get("test") === "1";
  const when = test ? { at: null } : parseSendAt(form.get("send_at"));
  if (when.error) return { error: when.error };
  const batch = randomUUID();
  const round = roundOf(form, project.sessions);

  const site = await siteUrl();
  const url = `${site}${mentorSheetPath(mentor.slug, `p-${project.id}`)}`;
  const docs = await inviteFiles(mentor.slug, form, site, when.at ? new Date(when.at) : new Date());
  if (docs.error) return { error: docs.error };
  const qr = await QRCode.toBuffer(url, { width: 480, margin: 2, color: { dark: "#0a0f1c", light: "#ffffff" } });
  const sessions = sessionCards(project);

  const targets = test ? [{ ...project.roster[picked[0]], email: mentor.email }] : picked.map((i) => project.roster![i]);
  const sent: string[] = [];
  const failed: string[] = [];
  for (const r of targets) {
    const hold = when.at ? { mentor: mentor.slug, source: "invite" as const, label: `${r.name} · ${project.name}${round ? ` ${round}회차` : ""}`, sendAt: when.at, batch } : null;
    const ok = await maybeSchedule(hold, () => mailInvite({
      mentor: mentor.slug,
      to: r.email,
      name: r.name,
      org: r.item,
      projectName: project.name,
      intro: project.intro ?? "",
      mail: project.mail,
      sessions,
      url,
      password,
      qr,
      instant: project.instant !== false,
      round,
      roundText: round ? roundTextOf(form) : null,
      files: docs.files,
      filesUntil: docs.until,
    }));
    (ok ? sent : failed).push(test ? `${r.name}(테스트 → ${mentor.email})` : r.name);
  }
  if (when.at) revalidatePath("/mentoring/admin");
  return { sent, failed, test, ...(when.at ? { scheduled: whenLabel(when.at) } : {}) };
}

/** 멘토 관리: 초대 메일 미리보기 (보내지 않음) */
export async function previewInvite(_prev: { html?: string; error?: string }, form: FormData): Promise<{ html?: string; subject?: string; error?: string }> {
  const access = await managementAccess();
  const store = getStore();
  if (!access || !store) return { error: "권한이 없습니다. 다시 로그인해 주세요." };
  const scope = access.role === "mentor" ? access.mentor.slug : undefined;
  const project = (await store.listProjects(scope)).find((x) => x.id === str(form, "project", 40));
  const mentor = project && findMentor(project.mentor);
  if (!project?.roster?.length || !mentor) return { error: "프로젝트를 찾지 못했습니다." };
  const person = project.roster[Number(form.getAll("to")[0] ?? 0)] ?? project.roster[0];
  const site = await siteUrl();
  const url = `${site}${mentorSheetPath(mentor.slug, `p-${project.id}`)}`;
  const docs = await inviteFiles(mentor.slug, form, site, new Date());
  if (docs.error) return { error: docs.error };
  const qr = await QRCode.toBuffer(url, { width: 480, margin: 2, color: { dark: "#0a0f1c", light: "#ffffff" } });
  const mail = buildInvite({
    mentor: mentor.slug,
    to: person.email,
    name: person.name,
    projectName: project.name,
    intro: project.intro ?? "",
    sessions: sessionCards(project),
    url,
    password: await mailPasswordOf(project),
    qr,
    instant: project.instant !== false,
    round: roundOf(form, project.sessions),
    roundText: roundTextOf(form),
    files: docs.files,
    filesUntil: docs.until,
  });
  return { subject: mail.subject, html: mail.html.replace("cid:signup-qr", `data:image/png;base64,${qr.toString("base64")}`) };
}

/** 자료 보내기: 제목·본문 (비우면 기본 문구) */
const filesText = (form: FormData) => ({
  subject: String(form.get("subject") ?? "").replace(/\s+/g, " ").trim().slice(0, 150),
  message: String(form.get("message") ?? "").replace(/\r\n/g, "\n").trim().slice(0, 2000),
});

/** 일반 안내의 링크 버튼: 일정 페이지(진행 중일 때) · 그 사람에게 공유된 자료 화면(공유 자료가 있을 때만) */
async function noticeLinks(project: Project, email: string, form: FormData, site: string) {
  const scheduleUrl = form.get("schedule") === "1" && project.status === "active" ? `${site}${mentorSheetPath(project.mentor, `p-${project.id}`)}` : undefined;
  const shared = form.get("share") === "1" ? await listParticipantMaterials(project.id, email, true).catch(() => []) : [];
  return { scheduleUrl, materialsUrl: shared.length ? `${site}${participantSharePath(project, email)}` : undefined };
}

/** 멘토 관리: 일반 안내 — 체크한 참가자에게 문구 · 자료함 자료(다운로드 버튼) · 링크 버튼. test면 멘토 본인에게 한 통 */
export async function sendProjectFiles(_prev: InviteState, form: FormData): Promise<InviteState> {
  const access = await managementAccess();
  const store = getStore();
  if (!access || !store) return { error: "권한이 없습니다. 다시 로그인해 주세요." };
  if (!mailEnabled()) return { error: "메일 발송이 아직 설정되지 않았습니다." };
  const scope = access.role === "mentor" ? access.mentor.slug : undefined;
  const project = (await store.listProjects(scope)).find((x) => x.id === str(form, "project", 40));
  const mentor = project && findMentor(project.mentor);
  if (!project?.roster?.length || !mentor) return { error: "프로젝트를 찾지 못했습니다." };
  const picked = [...new Set(form.getAll("to").map(Number))].filter((i) => project.roster![i]);
  if (!picked.length) return { error: "받을 사람을 한 명 이상 골라 주세요." };
  const text = filesText(form);
  if (!form.getAll("doc").length && !text.message && form.get("share") !== "1") return { error: "안내 내용을 쓰거나 자료를 하나 이상 골라 주세요." };
  const test = form.get("test") === "1";
  const when = test ? { at: null } : parseSendAt(form.get("send_at"));
  if (when.error) return { error: when.error };
  const site = await siteUrl();
  const docs = await inviteFiles(mentor.slug, form, site, when.at ? new Date(when.at) : new Date());
  if (docs.error) return { error: docs.error };
  const batch = randomUUID();
  // 테스트는 첫 사람의 내용(공유 자료 링크 포함)을 멘토에게
  const targets = test ? [{ ...project.roster[picked[0]], email: mentor.email, of: project.roster[picked[0]].email }] : picked.map((i) => ({ ...project.roster![i], of: project.roster![i].email }));
  const sent: string[] = [];
  const failed: string[] = [];
  for (const r of targets) {
    const hold = when.at ? { mentor: mentor.slug, source: "invite" as const, label: `${r.name} · ${project.name} 안내`, sendAt: when.at, batch } : null;
    const links = await noticeLinks(project, r.of, form, site);
    const ok = await maybeSchedule(hold, () => mailFiles({ mentor: mentor.slug, to: r.email, name: r.name, projectName: project.name, ...text, files: docs.files ?? [], filesUntil: docs.until, ...links }));
    (ok ? sent : failed).push(test ? `${r.name}(테스트 → ${mentor.email})` : r.name);
  }
  if (when.at) revalidatePath("/mentoring/admin");
  return { sent, failed, test, ...(when.at ? { scheduled: whenLabel(when.at) } : {}) };
}

/** 자료 보내기 미리보기 (보내지 않음) */
export async function previewProjectFiles(_prev: { html?: string; error?: string }, form: FormData): Promise<{ html?: string; subject?: string; error?: string }> {
  const access = await managementAccess();
  const store = getStore();
  if (!access || !store) return { error: "권한이 없습니다. 다시 로그인해 주세요." };
  const scope = access.role === "mentor" ? access.mentor.slug : undefined;
  const project = (await store.listProjects(scope)).find((x) => x.id === str(form, "project", 40));
  const mentor = project && findMentor(project.mentor);
  if (!project?.roster?.length || !mentor) return { error: "프로젝트를 찾지 못했습니다." };
  const person = project.roster[Number(form.getAll("to")[0] ?? 0)] ?? project.roster[0];
  const site = await siteUrl();
  const docs = await inviteFiles(mentor.slug, form, site, new Date());
  if (docs.error) return { error: docs.error };
  const mail = buildFilesMail({ mentor: mentor.slug, name: person.name, projectName: project.name, ...filesText(form), files: docs.files ?? [], filesUntil: docs.until, ...(await noticeLinks(project, person.email, form, site)) });
  return { subject: mail.subject, html: mail.html };
}
