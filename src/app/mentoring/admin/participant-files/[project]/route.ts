import { randomUUID } from "node:crypto";
import { managedParticipant } from "@/lib/mentoring/participant-access";
import { managementAccess } from "@/lib/mentoring/auth";
import { addParticipantMaterial } from "@/lib/mentoring/participant-storage";
import { MAX_PARTICIPANT_FILE_BYTES, type ParticipantMaterial } from "@/lib/mentoring/participants";
import { materialHeaders } from "@/lib/mentoring/material-response";

const invalidFile = "PDF, 한글, 워드, 파워포인트, 엑셀, PNG 또는 JPG 파일을 확인해 주세요.";
const tooLarge = "파일 한 개는 4MB까지 올릴 수 있습니다.";
const reply = (error: string, status: number) => Response.json({ error }, { status, headers: materialHeaders });
const zipExtensions = new Set(["hwpx", "docx", "xlsx", "pptx"]);
const maxRequestBytes = MAX_PARTICIPANT_FILE_BYTES + 32 * 1024;
class UploadSizeError extends Error {}

async function uploadForm(request: Request) {
  let received = 0;
  const body = request.body?.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      received += chunk.byteLength;
      if (received > maxRequestBytes) controller.error(new UploadSizeError());
      else controller.enqueue(chunk);
    },
  }));
  return new Response(body, { headers: { "Content-Type": request.headers.get("content-type") ?? "" } }).formData();
}

function verifiedMime(name: string, data: Buffer) {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "pdf" && data.subarray(0, 5).toString("ascii") === "%PDF-") return "application/pdf";
  if (ext === "png" && data.subarray(0, 8).toString("hex") === "89504e470d0a1a0a") return "image/png";
  if ((ext === "jpg" || ext === "jpeg") && data.subarray(0, 3).toString("hex") === "ffd8ff") return "image/jpeg";
  if (ext === "hwp" && data.subarray(0, 8).toString("hex") === "d0cf11e0a1b11ae1") return "application/octet-stream";
  if (zipExtensions.has(ext) && data.subarray(0, 4).toString("hex") === "504b0304") return "application/octet-stream";
  return null;
}

export async function POST(request: Request, { params }: { params: Promise<{ project: string }> }) {
  try {
    const origin = request.headers.get("origin");
    const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
    if (!origin || new URL(origin).host !== host) return reply("이 화면에서만 자료를 올릴 수 있습니다.", 403);
    if (Number(request.headers.get("content-length")) > maxRequestBytes) return reply(tooLarge, 413);
    if (!(await managementAccess())) return reply("로그인한 뒤 자료를 올려 주세요.", 403);
    const { project } = await params;
    const form = await uploadForm(request);
    const email = form.get("participant");
    if (typeof email !== "string" || !email || email.length > 120) return reply("참가자를 다시 선택해 주세요.", 400);
    const context = await managedParticipant(project, email);
    if (!context) return reply("이 참가자의 자료를 관리할 수 없습니다.", 403);
    const file = form.get("document");
    if (!(file instanceof File) || !file.size) return reply("파일을 선택해 주세요.", 400);
    if (file.size > MAX_PARTICIPANT_FILE_BYTES) return reply(tooLarge, 413);
    const name = file.name.split(/[\\/]/).at(-1)?.replace(/[\x00-\x1f\x7f]/g, "").trim() ?? "";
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
