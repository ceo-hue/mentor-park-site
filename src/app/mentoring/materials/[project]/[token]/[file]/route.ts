import { sharedParticipant, isMaterialId } from "@/lib/mentoring/participant-access";
import { readParticipantMaterial } from "@/lib/mentoring/participant-storage";
import { materialHeaders, materialResponse } from "@/lib/mentoring/material-response";

export async function GET(request: Request, { params }: { params: Promise<{ project: string; token: string; file: string }> }) {
  const { project, token, file } = await params;
  const context = isMaterialId(file) ? await sharedParticipant(project, token) : null;
  if (!context) return new Response(null, { status: 404, headers: materialHeaders });
  const data = await readParticipantMaterial(project, file, context.participant.email);
  if (!data) return new Response(null, { status: 404, headers: materialHeaders });
  return materialResponse(data.metadata, data.bytes, new URL(request.url).searchParams.has("download"));
}
