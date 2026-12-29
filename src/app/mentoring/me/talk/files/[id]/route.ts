import { siteAdminAccess } from "@/lib/mentoring/auth";
import { memberSession } from "@/lib/mentoring/member";
import { ownerOf } from "@/lib/mentoring/member-plaza";
import { sameOrigin, UploadSizeError } from "@/lib/mentoring/upload";
import { show, writeLocal } from "@/lib/talk/files";
import { talkStore } from "@/lib/talk/store";
import { idOk, VIDEO_BYTES } from "@/lib/talk/talk";

export const dynamic = "force-dynamic";
type Params = { params: Promise<{ id: string }> };
const no = (status: number) => new Response(null, { status, headers: { "Cache-Control": "private, no-store" } });

/** 공개된 글의 사진과 영상은 누구나, 숨긴 글의 것은 올린 사람과 사이트 관리자만 본다 */
export async function GET(request: Request, { params }: Params) {
  try {
    const { id } = await params, store = talkStore();
    const file = store && idOk(id) ? await store.file(id) : null;
    if (!store || !file?.ready) return no(404);
    if (!file.post || !(await store.posts({ ids: [file.post] })).length) {
      const session = await memberSession();
      if (!(session && ownerOf(session.identity) === file.owner) && !(await siteAdminAccess())) return no(404);
    }
    return await show(file, request.headers.get("range"));
  } catch { return no(503); }
}

/** 개발용 저장소일 때만: 운영에서는 브라우저가 Supabase로 바로 올린다 */
export async function PUT(request: Request, { params }: Params) {
  if (process.env.NODE_ENV === "production") return no(405);
  try {
    if (!sameOrigin(request)) return no(403);
    const { id } = await params, session = await memberSession(), file = idOk(id) ? await talkStore()?.file(id) : null;
    if (!session || !file || file.ready || file.owner !== ownerOf(session.identity)) return no(404);
    const parts: Uint8Array[] = [];
    let total = 0;
    for await (const chunk of request.body as unknown as AsyncIterable<Uint8Array>) {
      total += chunk.byteLength;
      if (total > VIDEO_BYTES) throw new UploadSizeError();
      parts.push(chunk);
    }
    return no(await writeLocal(id, Buffer.concat(parts)) ? 200 : 405);
  } catch (e) { return no(e instanceof UploadSizeError ? 413 : 503); }
}
