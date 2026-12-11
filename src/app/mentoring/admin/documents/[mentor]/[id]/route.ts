import { findMentor } from "@/content/mentors";
import { canManageMentor } from "@/lib/mentoring/auth";
import { deleteDocument, readDocuments, setDocumentKind } from "@/lib/mentoring/document-storage";
import { isDocumentKind } from "@/lib/mentoring/documents";
import { materialHeaders, materialResponse } from "@/lib/mentoring/material-response";
import { sameOrigin } from "@/lib/mentoring/upload";

/** 설정 탭: 올려 둔 서류 보기·내려받기·지우기 (멘토 관리 화면에서만) */

async function allowed(params: Promise<{ mentor: string; id: string }>) {
  const { mentor: slug, id } = await params;
  const mentor = findMentor(slug);
  return mentor && (await canManageMentor(mentor.slug)) ? { mentor: mentor.slug, id } : null;
}

export async function GET(request: Request, { params }: { params: Promise<{ mentor: string; id: string }> }) {
  const ok = await allowed(params);
  const found = ok ? (await readDocuments(ok.mentor, [ok.id]))[0] : null;
  if (!found) return new Response(null, { status: 404, headers: materialHeaders });
  return materialResponse({ ...found.doc, shared: false }, found.bytes, new URL(request.url).searchParams.has("download"));
}

/** 자료 구분 옮기기: { kind: "personal" | "content" } */
export async function PATCH(request: Request, { params }: { params: Promise<{ mentor: string; id: string }> }) {
  if (!sameOrigin(request)) return Response.json({ error: "이 화면에서만 바꿀 수 있습니다." }, { status: 403, headers: materialHeaders });
  const ok = await allowed(params);
  if (!ok) return Response.json({ error: "권한이 없습니다." }, { status: 403, headers: materialHeaders });
  const body = await request.json().catch(() => null);
  if (!isDocumentKind(body?.kind)) return Response.json({ error: "구분을 다시 골라 주세요." }, { status: 400, headers: materialHeaders });
  try {
    if (!(await setDocumentKind(ok.mentor, ok.id, body.kind))) return Response.json({ error: "Supabase에서 mentor_documents_kind.sql을 먼저 실행해 주세요." }, { status: 503, headers: materialHeaders });
    return Response.json({ ok: true }, { headers: materialHeaders });
  } catch (error) {
    console.error("[mentor documents kind]", error);
    return Response.json({ error: "옮기지 못했습니다. 다시 시도해 주세요." }, { status: 500, headers: materialHeaders });
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ mentor: string; id: string }> }) {
  if (!sameOrigin(request)) return Response.json({ error: "이 화면에서만 지울 수 있습니다." }, { status: 403, headers: materialHeaders });
  const ok = await allowed(params);
  if (!ok) return Response.json({ error: "권한이 없습니다." }, { status: 403, headers: materialHeaders });
  try {
    await deleteDocument(ok.mentor, ok.id);
    return Response.json({ ok: true }, { headers: materialHeaders });
  } catch (error) {
    console.error("[mentor documents delete]", error);
    return Response.json({ error: "지우지 못했습니다. 다시 시도해 주세요." }, { status: 500, headers: materialHeaders });
  }
}
