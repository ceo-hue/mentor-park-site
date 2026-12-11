import { randomUUID } from "node:crypto";
import { findMentor } from "@/content/mentors";
import { canManageMentor } from "@/lib/mentoring/auth";
import { addDocument, listDocuments } from "@/lib/mentoring/document-storage";
import { DOCUMENT_KINDS, isDocumentKind, kindOf, MAX_DOCUMENT_BYTES, MAX_DOCUMENTS, type MentorDocument } from "@/lib/mentoring/documents";
import { materialHeaders } from "@/lib/mentoring/material-response";
import { missingTable } from "@/lib/mentoring/store";
import { cleanFileName, sameOrigin, uploadForm, UploadSizeError, verifiedMime } from "@/lib/mentoring/upload";

/** 설정 탭: 보낼 서류 올리기 (파일 한 개씩) */

const tooLarge = "파일 한 개는 4MB까지 올릴 수 있습니다. PDF로 저장하거나 압축해 크기를 줄여 주세요.";
const reply = (error: string, status: number) => Response.json({ error }, { status, headers: materialHeaders });
const maxRequestBytes = MAX_DOCUMENT_BYTES + 32 * 1024;

export async function POST(request: Request, { params }: { params: Promise<{ mentor: string }> }) {
  try {
    if (!sameOrigin(request)) return reply("이 화면에서만 서류를 올릴 수 있습니다.", 403);
    if (Number(request.headers.get("content-length")) > maxRequestBytes) return reply(tooLarge, 413);
    const mentor = findMentor((await params).mentor);
    if (!mentor || !(await canManageMentor(mentor.slug))) return reply("로그인한 뒤 서류를 올려 주세요.", 403);
    const form = await uploadForm(request, maxRequestBytes);
    const rawKind = form.get("kind");
    const kind = isDocumentKind(rawKind) ? rawKind : "personal";
    const label = DOCUMENT_KINDS.find((k) => k.kind === kind)!.label;
    if ((await listDocuments(mentor.slug)).filter((d) => kindOf(d) === kind).length >= MAX_DOCUMENTS) return reply(`${label}는 ${MAX_DOCUMENTS}개까지 올려 둘 수 있습니다. 쓰지 않는 자료를 지워 주세요.`, 400);
    const file = form.get("document");
    if (!(file instanceof File) || !file.size) return reply("파일을 선택해 주세요.", 400);
    if (file.size > MAX_DOCUMENT_BYTES) return reply(tooLarge, 413);
    const name = cleanFileName(file.name);
    if (!name || name.length > 180) return reply("파일 이름을 180자 이내로 줄여 주세요.", 400);
    const bytes = Buffer.from(await file.arrayBuffer());
    const mime = verifiedMime(name, bytes);
    if (!mime) return reply("PDF, 한글, 워드, 파워포인트, 엑셀, 마크다운(.md), PNG 또는 JPG 파일을 확인해 주세요.", 400);
    const document: MentorDocument = { id: randomUUID(), name, mime, size: bytes.length, created_at: new Date().toISOString(), kind };
    await addDocument(mentor.slug, document, bytes);
    return Response.json({ document }, { status: 201, headers: materialHeaders });
  } catch (error) {
    if (error instanceof UploadSizeError) return reply(tooLarge, 413);
    if (missingTable(error)) return reply("Supabase에서 mentor_documents.sql을 먼저 실행해 주세요.", 503);
    console.error("[mentor documents upload]", error);
    return reply("서류를 올리지 못했습니다. 다시 시도해 주세요.", 500);
  }
}
