import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import type { ParticipantMaterial } from "./participants";
import { writePrivateFile } from "./store";

const root = path.join(process.cwd(), ".data", "mentoring-participants");
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const projectFolder = (project: string) => path.join(root, hash(project));
const materialsFolder = (project: string) => path.join(projectFolder(project), "materials");
type MaterialRecord = ParticipantMaterial & { participant_key: string; created_at: string };

async function readLocal(file: string): Promise<Buffer | null> {
  try { return await fs.readFile(file); }
  catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return null; throw error; }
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
    if (!response.ok) throw new Error(`Participant storage returned ${response.status}`);
    const text = await response.text();
    return text ? JSON.parse(text) : null;
  };
}

const projectFilter = (project: string) => `project=eq.${encodeURIComponent(project)}`;
const participantFilter = (project: string, email: string) => `${projectFilter(project)}&participant_key=eq.${hash(email)}`;
const materialFilter = (project: string, id: string) => `${projectFilter(project)}&id=eq.${id}`;
const materialColumns = "id,name,mime,size,shared,participant_key,created_at";
const materialMeta = (folder: string, id: string) => path.join(folder, `${id}.json`);
const materialBytes = (folder: string, id: string) => path.join(folder, `${id}.bin`);
const notePath = (project: string, email: string) => path.join(projectFolder(project), "notes", `${hash(email)}.txt`);

export async function readParticipantNote(project: string, email: string) {
  const req = supabase();
  if (req) return (await req(`mentor_participant_notes?select=note&${participantFilter(project, email)}`))?.[0]?.note as string ?? "";
  return (await readLocal(notePath(project, email)))?.toString("utf8") ?? "";
}

export async function writeParticipantNote(project: string, email: string, note: string) {
  const req = supabase();
  if (req) {
    await req("mentor_participant_notes", { method: "POST", headers: { Prefer: "resolution=merge-duplicates" }, body: JSON.stringify({ project, participant_key: hash(email), note }) });
    return;
  }
  await writePrivateFile(notePath(project, email), note);
}

async function localMaterial(folder: string, id: string): Promise<MaterialRecord | null> {
  const metadata = await readLocal(materialMeta(folder, id));
  return metadata ? JSON.parse(metadata.toString("utf8")) : null;
}

export async function listParticipantMaterials(project: string, email: string, sharedOnly = false): Promise<ParticipantMaterial[]> {
  const req = supabase();
  let results: MaterialRecord[];
  if (req) {
    results = await req(`mentor_participant_materials?select=${materialColumns}&${participantFilter(project, email)}${sharedOnly ? "&shared=is.true" : ""}&order=created_at.desc`);
  } else {
    const folder = materialsFolder(project);
    const names = await fs.readdir(folder).catch((error) => { if (error.code === "ENOENT") return []; throw error; });
    results = (await Promise.all(names.filter((name) => name.endsWith(".json")).map((name) => localMaterial(folder, name.slice(0, -5)))))
      .filter((record): record is MaterialRecord => Boolean(record && record.participant_key === hash(email) && (!sharedOnly || record.shared)))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }
  return results.map(({ id, name, mime, size, shared }) => ({ id, name, mime, size, shared }));
}

export async function addParticipantMaterial(project: string, email: string, material: ParticipantMaterial, bytes: Buffer) {
  const req = supabase();
  const record: MaterialRecord = { ...material, participant_key: hash(email), created_at: new Date().toISOString() };
  if (req) {
    await req("mentor_participant_materials", { method: "POST", body: JSON.stringify({ project, ...record, content: bytes.toString("base64") }) });
    return;
  }
  const folder = materialsFolder(project);
  const dataFile = materialBytes(folder, material.id);
  await writePrivateFile(dataFile, bytes);
  try { await writePrivateFile(materialMeta(folder, material.id), JSON.stringify(record)); }
  catch (error) { await fs.rm(dataFile, { force: true }); throw error; }
}

export async function readParticipantMaterial(project: string, id: string, guestEmail?: string) {
  const req = supabase();
  if (req) {
    const filter = guestEmail ? `&participant_key=eq.${hash(guestEmail)}&shared=is.true` : "";
    const record: (MaterialRecord & { content: string }) | undefined = (await req(`mentor_participant_materials?select=${materialColumns},content&${materialFilter(project, id)}${filter}`))?.[0];
    if (!record) return null;
    const { content, ...metadata } = record;
    return { metadata, bytes: Buffer.from(content, "base64") };
  }
  const folder = materialsFolder(project);
  const metadata = await localMaterial(folder, id);
  if (!metadata || (guestEmail && (!metadata.shared || metadata.participant_key !== hash(guestEmail)))) return null;
  const bytes = await readLocal(materialBytes(folder, id));
  return bytes ? { metadata, bytes } : null;
}

export async function setMaterialVisibility(project: string, email: string, id: string, shared: boolean) {
  const req = supabase();
  if (req) return Boolean((await req(`mentor_participant_materials?${materialFilter(project, id)}&participant_key=eq.${hash(email)}&select=id`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ shared }) }))?.length);
  const folder = materialsFolder(project);
  const record = await localMaterial(folder, id);
  if (!record || record.participant_key !== hash(email)) return false;
  await writePrivateFile(materialMeta(folder, id), JSON.stringify({ ...record, shared }));
  return true;
}

/** 참가자 자료 하나를 지운다 (파일과 기록 모두, 되돌릴 수 없음). 그 참가자의 자료일 때만 */
export async function deleteParticipantMaterial(project: string, email: string, id: string) {
  const req = supabase();
  if (req) return Boolean((await req(`mentor_participant_materials?${materialFilter(project, id)}&participant_key=eq.${hash(email)}&select=id`, { method: "DELETE", headers: { Prefer: "return=representation" } }))?.length);
  const folder = materialsFolder(project);
  const record = await localMaterial(folder, id);
  if (!record || record.participant_key !== hash(email)) return false;
  await fs.rm(materialMeta(folder, id), { force: true });
  await fs.rm(materialBytes(folder, id), { force: true });
  return true;
}

/** 참가자를 가리키는 키 (이메일의 해시) */
export const participantKey = (email: string) => hash(email.trim().toLowerCase());

/** 프로젝트의 모든 참가자 자료 목록 (내용 없이, 참가자 키 포함). 담당자 보고에 넣을 자료를 고를 때 쓴다 */
export async function listProjectMaterials(project: string): Promise<(ParticipantMaterial & { participant_key: string })[]> {
  const req = supabase();
  let results: MaterialRecord[];
  if (req) {
    results = await req(`mentor_participant_materials?select=${materialColumns}&${projectFilter(project)}&order=created_at.desc`);
  } else {
    const folder = materialsFolder(project);
    const names = await fs.readdir(folder).catch((error) => { if (error.code === "ENOENT") return []; throw error; });
    results = (await Promise.all(names.filter((name) => name.endsWith(".json")).map((name) => localMaterial(folder, name.slice(0, -5)))))
      .filter((record): record is MaterialRecord => Boolean(record))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }
  return results.map(({ id, name, mime, size, shared, participant_key }) => ({ id, name, mime, size, shared, participant_key }));
}
