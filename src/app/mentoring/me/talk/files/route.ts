import { randomBytes } from "node:crypto";
import { after } from "next/server";
import { memberSession } from "@/lib/mentoring/member";
import { ownerOf } from "@/lib/mentoring/member-plaza";
import { missingTable } from "@/lib/mentoring/store";
import { sameOrigin } from "@/lib/mentoring/upload";
import { rateLimiter } from "@/lib/site/rate-limit";
import { inspect, removeFiles, uploadUrl } from "@/lib/talk/files";
import { talkStore } from "@/lib/talk/store";
import { idOk, IMAGE_BYTES, MIMES, sniff, VIDEO_BYTES, type Mime } from "@/lib/talk/talk";

/**
 * 사진과 영상 올리기: {mime,size}로 자리를 받고 → 받은 주소에 PUT → {done:id}로 내용을 확인한다.
 * 글에 붙이지 않은 파일은 하루 뒤에 지운다.
 */
export const dynamic = "force-dynamic";
const starts = rateLimiter(60 * 60_000);
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store", Vary: "Cookie" } });
const limit = (mime: string) => mime.startsWith("video/") ? VIDEO_BYTES : IMAGE_BYTES;

export async function POST(request: Request) {
  let from = false;
  try { from = sameOrigin(request); } catch { /* 알 수 없는 곳 */ }
  if (!from || !request.headers.get("content-type")?.startsWith("application/json")) return reply({ error: "origin" }, 403);
  const body = await request.json().catch(() => null);
  try {
    const session = await memberSession();
    if (!session) return reply({ error: "login" }, 401);
    const store = talkStore();
    if (!store) return reply({ error: "storage" }, 503);
    const owner = ownerOf(session.identity);

    if (body?.done !== undefined) {
      const row = idOk(body.done) ? await store.file(body.done) : null;
      if (!row || row.owner !== owner || row.post) return reply({ error: "missing" }, 404);
      const got = await inspect(row.id), mime = got && sniff(got.head);
      if (!got || !mime || mime.split("/")[0] !== row.mime.split("/")[0] || got.size > limit(mime)) {
        await removeFiles(store, [row.id]).catch(() => undefined);
        return reply({ error: got && mime && got.size > limit(mime) ? "size" : "type" }, 415);
      }
      await store.saveFile({ ...row, mime, size: got.size, ready: true });
      return reply({ ok: true });
    }

    const mime = body?.mime as Mime, size = body?.size;
    if (!MIMES.includes(mime)) return reply({ error: "type" }, 415);
    if (!Number.isInteger(size) || size <= 0 || size > limit(mime)) return reply({ error: "size" }, 413);
    if (starts(owner, 80) || (await store.files({ owner, loose: true })).length >= 60) return reply({ error: "busy" }, 429);
    const id = randomBytes(18).toString("base64url");
    await store.saveFile({ id, owner, post: null, mime, size, ready: false, created_at: new Date().toISOString() });
    after(async () => {
      try { await removeFiles(store, (await store.files({ stale: new Date(Date.now() - 864e5).toISOString() })).map(f => f.id)); } catch { /* 다음에 다시 */ }
    });
    return reply({ id, url: await uploadUrl(id) });
  } catch (e) {
    return reply({ error: missingTable(e) ? "table" : "write" }, 503);
  }
}
