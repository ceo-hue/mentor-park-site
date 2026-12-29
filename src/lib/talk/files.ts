import "server-only";
import { createReadStream, promises as fs } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { writePrivateFile } from "@/lib/mentoring/store";
import { supabaseHeaders, type FileRow, type TalkStore } from "./store";
import { fileHref } from "./talk";

/**
 * 사진과 영상의 내용. Supabase Storage의 비공개 상자 "talk"에 두고 짧게 쓰는 주소로만 보여 준다.
 * 큰 영상은 사이트 서버를 거치지 못하므로 브라우저가 받은 주소로 바로 올린다. 없으면(개발) .data/talk-files.
 */
const BOX = "talk";
const DIR = path.join(process.cwd(), ".data", "talk-files");
const localFile = (id: string) => path.join(DIR, id.replace(/[^A-Za-z0-9_-]/g, "") + ".bin");

function storage() {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  const base = url.replace(/\/$/, "") + "/storage/v1";
  return { base, call: (resource: string, init: RequestInit = {}) => fetch(base + resource, { ...init, cache: "no-store", headers: { ...supabaseHeaders(key), ...init.headers } }) };
}
const json = (method: string, body: unknown): RequestInit => ({ method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

/** 브라우저가 PUT으로 올릴 주소 */
export async function uploadUrl(id: string): Promise<string> {
  const s = storage();
  if (!s) return fileHref(id);
  const res = await s.call(`/object/upload/sign/${BOX}/${id}`, json("POST", {}));
  if (!res.ok) throw new Error("Talk upload " + res.status);
  return s.base + (await res.json()).url;
}

/** 올라온 파일의 머리와 크기. 아직 없으면 null */
export async function inspect(id: string): Promise<{ head: Uint8Array; size: number } | null> {
  const s = storage();
  if (!s) {
    const handle = await fs.open(localFile(id)).catch(() => null);
    if (!handle) return null;
    try {
      const head = Buffer.alloc(32);
      await handle.read(head, 0, 32, 0);
      return { head, size: (await handle.stat()).size };
    } finally { await handle.close(); }
  }
  const res = await s.call(`/object/${BOX}/${id}`, { headers: { Range: "bytes=0-31" } });
  if (!res.ok || !res.body) { await res.body?.cancel(); return null; }
  const reader = res.body.getReader(), first = await reader.read();
  await reader.cancel();
  const size = Number(res.headers.get("content-range")?.split("/")[1] ?? (res.status === 200 ? res.headers.get("content-length") : NaN));
  return first.value && Number.isFinite(size) ? { head: first.value, size } : null;
}

/** 파일을 보여 주는 응답 */
export async function show(file: FileRow, range: string | null): Promise<Response> {
  const s = storage();
  if (s) {
    const res = await s.call(`/object/sign/${BOX}/${file.id}`, json("POST", { expiresIn: 3600 }));
    if (!res.ok) return new Response(null, { status: res.status === 400 || res.status === 404 ? 404 : 503 });
    return new Response(null, { status: 302, headers: { Location: s.base + (await res.json()).signedURL, "Cache-Control": "private, max-age=3000" } });
  }
  const target = localFile(file.id), total = (await fs.stat(target).catch(() => null))?.size;
  if (total === undefined) return new Response(null, { status: 404 });
  const headers: Record<string, string> = { "Content-Type": file.mime, "Accept-Ranges": "bytes", "Cache-Control": "private, max-age=3000" };
  // 영상은 필요한 부분만 나눠 달라고 한다
  const part = /^bytes=(\d+)-(\d*)$/.exec(range ?? "");
  const start = part ? Number(part[1]) : 0, end = part?.[2] ? Math.min(Number(part[2]), total - 1) : total - 1;
  if (start > end) return new Response(null, { status: 416, headers: { "Content-Range": "bytes */" + total } });
  headers["Content-Length"] = String(end - start + 1);
  if (part) headers["Content-Range"] = `bytes ${start}-${end}/${total}`;
  return new Response(Readable.toWeb(createReadStream(target, { start, end })) as ReadableStream, { status: part ? 206 : 200, headers });
}

/** 개발용 저장소에만 쓴다 */
export async function writeLocal(id: string, bytes: Buffer) {
  if (storage()) return false;
  await writePrivateFile(localFile(id), bytes);
  return true;
}

/** 내용과 기록을 함께 지운다. 내용을 지우지 못하면 기록을 남겨 다음에 다시 지운다 */
export async function removeFiles(store: TalkStore, ids: string[]) {
  if (!ids.length) return;
  const s = storage();
  if (s) {
    const res = await s.call(`/object/${BOX}`, json("DELETE", { prefixes: ids }));
    if (!res.ok) throw new Error("Talk delete " + res.status);
  } else await Promise.all(ids.map(id => fs.rm(localFile(id), { force: true })));
  await store.dropFiles(ids);
}
