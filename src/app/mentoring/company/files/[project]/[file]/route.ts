import { companySession } from "@/lib/mentoring/company-access";
import { isMaterialId } from "@/lib/mentoring/participant-access";
import { readParticipantMaterial } from "@/lib/mentoring/participant-storage";
import { materialHeaders, materialResponse } from "@/lib/mentoring/material-response";

/** 기업 화면의 공유 자료: 로그인한 기업에게 공유된 파일만 연다 */
export async function GET(request: Request, { params }: { params: Promise<{ project: string; file: string }> }) {
  const { project, file } = await params;
  const email = await companySession();
  if (!email || !isMaterialId(file) || !/^[a-z0-9_-]{1,40}$/i.test(project)) return new Response(null, { status: 404, headers: materialHeaders });
  const data = await readParticipantMaterial(project, file, email);
  if (!data) return new Response(null, { status: 404, headers: materialHeaders });
  return materialResponse(data.metadata, data.bytes, new URL(request.url).searchParams.has("download"));
}
