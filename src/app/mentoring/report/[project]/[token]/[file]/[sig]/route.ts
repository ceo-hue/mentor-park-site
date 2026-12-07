import { isMaterialId } from "@/lib/mentoring/participant-access";
import { readParticipantMaterial } from "@/lib/mentoring/participant-storage";
import { materialHeaders, materialResponse } from "@/lib/mentoring/material-response";
import { reportFileAccess } from "@/lib/mentoring/report";

/** 기관 담당자: 보고 메일에 담긴 참가자 자료 내려받기. 담당자 · 파일마다 서명한 주소만 열린다 */
export async function GET(_request: Request, { params }: { params: Promise<{ project: string; token: string; file: string; sig: string }> }) {
  const { project, token, file, sig } = await params;
  const allowed = isMaterialId(file) ? await reportFileAccess(project, token, file, sig) : null;
  if (!allowed) return new Response(null, { status: 404, headers: materialHeaders });
  const data = await readParticipantMaterial(project, file);
  if (!data) return new Response(null, { status: 404, headers: materialHeaders });
  return materialResponse(data.metadata, data.bytes, true);
}
