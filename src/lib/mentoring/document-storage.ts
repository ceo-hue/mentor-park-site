import { promises as fs } from "node:fs";
import path from "node:path";
import type { DocumentKind, MentorDocument } from "./documents";
import { writePrivateFile } from "./store";

/**
 * 보낼 서류 저장: Supabase가 있으면 mentor_documents 표(내용은 base64), 없으면(개발) .data 폴더.
 * 표가 아직 없으면 목록은 null (설정 탭에서 SQL 안내를 보인다).
 */

const root = path.join(process.cwd(), ".data", "mentor-documents");
const folder = (mentor: string) => path.join(root, mentor.replace(/[^a-z0-9-]/gi, ""));
const BASE_COLUMNS = "id,name,mime,size,created_at";
/** kind 칸이 아직 없으면(mentor_documents_kind.sql 전) 빼고 읽는다 */
let hasKind = true;
const columns = () => (hasKind ? `${BASE_COLUMNS},kind` : BASE_COLUMNS);
const missingKind = (e: unknown) => e instanceof Error && /42703|kind/.test(e.message);
async function withKind<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (e) {
    if (!hasKind || !missingKind(e)) throw e;
    hasKind = false;
    return run();
  }
}

function supabase() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    if (process.env.NODE_ENV === "production") throw new Error("Mentoring storage unavailable");
    return null;
  }
  return async (resource: string, init?: RequestInit) => {
    const response = await fetch(`${url.replace(/\/$/, "")}/rest/v1/${resource}`, {
      ...init,
      cache: "no-store",
      headers: { apikey: key, ...(!key.startsWith("sb_") ? { Authorization: `Bearer ${key}` } : {}), "Content-Type": "application/json", ...init?.headers },
    });
    const text = await response.text();
    // 표가 없을 때의 응답(PGRST205)을 오류 문구에 담아 missingTable로 알아보게 한다
    if (!response.ok) throw new Error(`Document storage returned ${response.status}: ${text.slice(0, 300)}`);
    return text ? JSON.parse(text) : null;
  };
}

async function readLocal(file: string) {
  try {
    return await fs.readFile(file);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
}
const metaFile = (mentor: string, id: string) => path.join(folder(mentor), `${id}.json`);
const bytesFile = (mentor: string, id: string) => path.join(folder(mentor), `${id}.bin`);
const m = (mentor: string) => `mentor=eq.${encodeURIComponent(mentor)}`;
const idOk = (id: string) => /^[0-9a-f-]{36}$/.test(id);

export async function listDocuments(mentor: string): Promise<MentorDocument[]> {
  const req = supabase();
  if (req) return withKind(() => req(`mentor_documents?select=${columns()}&${m(mentor)}&order=created_at.asc`));
  const names = await fs.readdir(folder(mentor)).catch((e) => (e.code === "ENOENT" ? [] : Promise.reject(e)));
  const docs = await Promise.all(names.filter((n: string) => n.endsWith(".json")).map(async (n: string) => JSON.parse((await readLocal(path.join(folder(mentor), n)))!.toString("utf8")) as MentorDocument));
  return docs.sort((a, b) => a.created_at.localeCompare(b.created_at));
}

export async function addDocument(mentor: string, doc: MentorDocument, bytes: Buffer) {
  const req = supabase();
  if (req) {
    await withKind(() => {
      const { kind, ...rest } = doc;
      return req("mentor_documents", { method: "POST", body: JSON.stringify({ mentor, ...rest, ...(hasKind && kind ? { kind } : {}), content: bytes.toString("base64") }) });
    });
    return;
  }
  await writePrivateFile(bytesFile(mentor, doc.id), bytes);
  await writePrivateFile(metaFile(mentor, doc.id), JSON.stringify(doc));
}

/** 서류 여러 개를 내용과 함께 (고른 순서대로, 없는 것은 뺀다) */
export async function readDocuments(mentor: string, ids: string[]): Promise<{ doc: MentorDocument; bytes: Buffer }[]> {
  const wanted = ids.filter(idOk);
  if (!wanted.length) return [];
  const req = supabase();
  if (req) {
    const rows: (MentorDocument & { content: string })[] = await withKind(() => req(`mentor_documents?select=${columns()},content&${m(mentor)}&id=in.(${wanted.join(",")})`));
    return wanted
      .map((id) => rows.find((r) => r.id === id))
      .filter((r): r is MentorDocument & { content: string } => Boolean(r))
      .map(({ content, ...doc }) => ({ doc, bytes: Buffer.from(content, "base64") }));
  }
  const out: { doc: MentorDocument; bytes: Buffer }[] = [];
  for (const id of wanted) {
    const [meta, bytes] = await Promise.all([readLocal(metaFile(mentor, id)), readLocal(bytesFile(mentor, id))]);
    if (meta && bytes) out.push({ doc: JSON.parse(meta.toString("utf8")), bytes });
  }
  return out;
}

/** 자료 구분 바꾸기 (개인자료 ↔ 멘토 콘텐츠). kind 칸이 없으면 false */
export async function setDocumentKind(mentor: string, id: string, kind: DocumentKind): Promise<boolean> {
  if (!idOk(id)) return false;
  const req = supabase();
  if (req) {
    try {
      await req(`mentor_documents?${m(mentor)}&id=eq.${id}`, { method: "PATCH", body: JSON.stringify({ kind }) });
      return true;
    } catch (e) {
      if (missingKind(e)) return false;
      throw e;
    }
  }
  const meta = await readLocal(metaFile(mentor, id));
  if (!meta) return false;
  await writePrivateFile(metaFile(mentor, id), JSON.stringify({ ...JSON.parse(meta.toString("utf8")), kind }));
  return true;
}

export async function deleteDocument(mentor: string, id: string) {
  if (!idOk(id)) return;
  const req = supabase();
  if (req) {
    await req(`mentor_documents?${m(mentor)}&id=eq.${id}`, { method: "DELETE" });
    return;
  }
  await Promise.all([fs.rm(metaFile(mentor, id), { force: true }), fs.rm(bytesFile(mentor, id), { force: true })]);
}
