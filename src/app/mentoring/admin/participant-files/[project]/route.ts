import { randomUUID } from "node:crypto";
import { managedParticipant } from "@/lib/mentoring/participant-access";
import { managementAccess } from "@/lib/mentoring/auth";
import { addParticipantMaterial } from "@/lib/mentoring/participant-storage";
import { readDocuments } from "@/lib/mentoring/document-storage";
import { MAX_INVITE_DOCUMENTS } from "@/lib/mentoring/documents";
import { MAX_PARTICIPANT_FILE_BYTES, type ParticipantMaterial } from "@/lib/mentoring/participants";
import { materialHeaders } from "@/lib/mentoring/material-response";
import { cleanFileName, sameOrigin, uploadForm, UploadSizeError, verifiedMime } from "@/lib/mentoring/upload";

const invalidFile = "PDF, 한글, 워드, 파워포인트, 엑셀, 마크다운(.md), PNG 또는 JPG 파일을 확인해 주세요.";
const tooLarge = "파일 한 개는 4MB까지 올릴 수 있습니다.";
const reply = (error: string, status: number) => Response.json({ error }, { status, headers: materialHeaders });
const maxRequestBytes = MAX_PARTICIPANT_FILE_BYTES + 32 * 1024;

export async function POST(request: Request, { params }: { params: Promise<{ project: string }> }) {
  try {
    if (!sameOrigin(request)) return reply("이 화면에서만 자료를 올릴 수 있습니다.", 403);
    if (Number(request.headers.get("content-length")) > maxRequestBytes) return reply(tooLarge, 413);
    if (!(await managementAccess())) return reply("로그인한 뒤 자료를 올려 주세요.", 403);
    const { project } = await params;
    if (request.headers.get("content-type")?.startsWith("application/json")) return await fromLibrary(project, await request.json().catch(() => null));
    const form = await uploadForm(request, maxRequestBytes);
    const email = form.get("participant");
    if (typeof email !== "string" || !email || email.length > 120) return reply("참가자를 다시 선택해 주세요.", 400);
    const context = await managedParticipant(project, email);
    if (!context) return reply("이 참가자의 자료를 관리할 수 없습니다.", 403);
    const file = form.get("document");
    if (!(file instanceof File) || !file.size) return reply("파일을 선택해 주세요.", 400);
    if (file.size > MAX_PARTICIPANT_FILE_BYTES) return reply(tooLarge, 413);
    const name = cleanFileName(file.name);
    if (!name || name.length > 180) return reply("파일 이름을 180자 이내로 줄여 주세요.", 400);
    const bytes = Buffer.from(await file.arrayBuffer());
    const mime = verifiedMime(name, bytes);
    if (!mime) return reply(invalidFile, 400);
    const material: ParticipantMaterial = { id: randomUUID(), name, mime, size: file.size, shared: form.get("visibility") === "shared" };
    await addParticipantMaterial(project, context.participant.email, material, bytes);
    return Response.json({ material }, { status: 201, headers: materialHeaders });
  } catch (error) {
    if (error instanceof UploadSizeError) return reply(tooLarge, 413);
    return reply("파일을 올리지 못했습니다. 다시 시도해 주세요.", 500);
  }
}

/** 자료함에서 가져오기: 멘토가 자료함에 올려 둔 자료를 이 참가자 자료로 복사한다 (다시 올리지 않아도 된다) */
async function fromLibrary(project: string, body: { participant?: unknown; ids?: unknown; visibility?: unknown } | null) {
  const email = body?.participant;
  if (typeof email !== "string" || !email || email.length > 120) return reply("참가자를 다시 선택해 주세요.", 400);
  const ids = Array.isArray(body?.ids) ? [...new Set(body.ids.filter((x): x is string => typeof x === "string"))].slice(0, MAX_INVITE_DOCUMENTS) : [];
  if (!ids.length) return reply("가져올 자료를 하나 이상 골라 주세요.", 400);
  const context = await managedParticipant(project, email);
  if (!context) return reply("이 참가자의 자료를 관리할 수 없습니다.", 403);
  const found = await readDocuments(context.project.mentor, ids);
  if (!found.length) return reply("고른 자료를 자료함에서 찾지 못했습니다.", 404);
  const shared = body?.visibility === "shared";
  const materials: ParticipantMaterial[] = [];
  for (const { doc, bytes } of found) {
    const material: ParticipantMaterial = { id: randomUUID(), name: doc.name, mime: doc.mime, size: bytes.length, shared };
    await addParticipantMaterial(project, context.participant.email, material, bytes);
    materials.push(material);
  }
  return Response.json({ materials }, { status: 201, headers: materialHeaders });
}
