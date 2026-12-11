"use server";

import { siteUrl } from "@/lib/mentoring/site";
import { managedParticipant, isMaterialId, participantSharePath } from "@/lib/mentoring/participant-access";
import { deleteParticipantMaterial, listParticipantMaterials, readParticipantNote, setMaterialVisibility, writeParticipantNote } from "@/lib/mentoring/participant-storage";
import { mailEnabled, mailParticipant, maybeSchedule } from "@/lib/mentoring/mail";
import { parseSendAt, whenLabel } from "@/lib/mentoring/mailQueue";
import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import { mentorSheetPath } from "@/lib/mentoring/access";
import type { ParticipantMaterial } from "@/lib/mentoring/participants";

const accessError = "이 참가자를 관리할 수 없습니다.";
type Result = { error?: string; ok?: boolean; scheduled?: string };
type WorkspaceResult = Result & { note?: string; materials?: ParticipantMaterial[]; sharePath?: string };

export async function loadParticipantWorkspace(id: string, email: string): Promise<WorkspaceResult> {
  try {
    const context = await managedParticipant(id, email);
    if (!context) return { error: accessError };
    const [note, materials] = await Promise.all([readParticipantNote(id, context.participant.email), listParticipantMaterials(id, context.participant.email)]);
    return { ok: true, note, materials, sharePath: participantSharePath(context.project, context.participant.email) };
  } catch { return { error: "메모와 자료를 불러오지 못했습니다." }; }
}

export async function saveParticipantNote(id: string, email: string, note: string): Promise<Result> {
  try {
    const context = await managedParticipant(id, email);
    if (!context) return { error: accessError };
    if (typeof note !== "string" || note.length > 2000) return { error: "메모는 2,000자까지 저장할 수 있습니다." };
    await writeParticipantNote(id, context.participant.email, note.trim());
    return { ok: true };
  } catch { return { error: "메모를 저장하지 못했습니다." }; }
}

export async function updateParticipantVisibility(project: string, email: string, file: string, shared: boolean): Promise<Result> {
  if (!isMaterialId(file) || typeof shared !== "boolean") return { error: "자료를 다시 확인해 주세요." };
  try {
    const context = await managedParticipant(project, email);
    if (!context) return { error: accessError };
    const updated = await setMaterialVisibility(project, context.participant.email, file, shared);
    return updated ? { ok: true } : { error: "자료를 찾을 수 없습니다." };
  } catch { return { error: "공유 범위를 변경하지 못했습니다." }; }
}

/** 참가자 자료 지우기: 파일과 기록을 함께 지운다 (멘티 자료 화면·담당자 보고에서도 사라짐) */
export async function removeParticipantMaterial(project: string, email: string, file: string): Promise<Result> {
  if (!isMaterialId(file)) return { error: "자료를 다시 확인해 주세요." };
  try {
    const context = await managedParticipant(project, email);
    if (!context) return { error: accessError };
    const removed = await deleteParticipantMaterial(project, context.participant.email, file);
    return removed ? { ok: true } : { error: "자료를 찾을 수 없습니다. 이미 지워졌을 수 있습니다." };
  } catch { return { error: "자료를 지우지 못했습니다. 잠시 후 다시 시도해 주세요." }; }
}

export async function sendParticipantNotice(id: string, email: string, subject: string, message: string, includeMaterials: boolean, sendAt?: string): Promise<Result> {
  try {
    const context = await managedParticipant(id, email);
    if (!context) return { error: accessError };
    const { project, participant } = context;
    if (!mailEnabled()) return { error: "이 서버에 메일 발송 설정이 필요합니다." };
    if (!/^[\w.!#$%&'*+/=?^`{|}~-]+@[a-z\d.-]+\.[a-z\d-]+$/i.test(participant.email)) return { error: "참가자의 이메일 주소를 확인해 주세요." };
    const title = typeof subject === "string" ? subject.trim() : "";
    const body = typeof message === "string" ? message.trim() : "";
    if (!title || title.length > 200 || /[\r\n]/.test(title) || !body || body.length > 6000) return { error: "메일 제목과 내용을 확인해 주세요." };
    const when = parseSendAt(sendAt);
    if (when.error) return { error: when.error };

    const origin = new URL(await siteUrl()).origin;
    const files = includeMaterials === true ? await listParticipantMaterials(id, participant.email, true) : [];
    if (includeMaterials === true && !files.length) return { error: "공유된 자료가 없습니다. 자료의 공유 범위를 확인해 주세요." };
    const hold = when.at ? { mentor: project.mentor, source: "notice" as const, label: `${participant.name || participant.email} · ${project.name}`, sendAt: when.at, batch: randomUUID() } : null;
    const sent = await maybeSchedule(hold, () => mailParticipant({
      mentor: project.mentor, to: participant.email, subject: title, message: body,
      scheduleUrl: project.status === "active" ? `${origin}${mentorSheetPath(project.mentor, `p-${project.id}`)}` : undefined,
      materialsUrl: files.length ? `${origin}${participantSharePath(project, participant.email)}` : undefined,
    }));
    if (sent && when.at) {
      revalidatePath("/mentoring/admin");
      return { ok: true, scheduled: whenLabel(when.at) };
    }
    return sent ? { ok: true } : { error: "메일을 보내지 못했습니다. 발송 설정을 확인해 주세요." };
  } catch { return { error: "메일을 보내지 못했습니다. 잠시 후 다시 시도해 주세요." }; }
}
