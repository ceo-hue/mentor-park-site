import { managedParticipantProject, isMaterialId } from "@/lib/mentoring/participant-access";
import { readParticipantMaterial } from "@/lib/mentoring/participant-storage";
import { materialHeaders, materialResponse } from "@/lib/mentoring/material-response";

export async function GET(request: Request, { params }: { params: Promise<{ project: string; file: string }> }) {
  const { project, file } = await params;
  if (!isMaterialId(file) || !(await managedParticipantProject(project))) return new Response(null, { status: 404, headers: materialHeaders });
  const data = await readParticipantMaterial(project, file);
  if (!data) return new Response(null, { status: 404, headers: materialHeaders });
  return materialResponse(data.metadata, data.bytes, new URL(request.url).searchParams.has("download"));
}
