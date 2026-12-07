import { randomUUID } from "node:crypto";
import { findMentor } from "@/content/mentors";
import { todayKST } from "@/lib/mentoring/config";
import { readDocumentLinkToken } from "@/lib/mentoring/document-links";
import { readDocuments } from "@/lib/mentoring/document-storage";
import { materialResponse } from "@/lib/mentoring/material-response";
import { getStore } from "@/lib/mentoring/store";

/**
 * 서류 메일의 '다운로드' 버튼: 서명된 링크로 서류 하나를 바로 내려받는다 (로그인 없이, 기한까지).
 * 받은 고객이 내려받으면 고객 기록에 하루 한 번 남긴다. 안 되면 안내 화면으로 보낸다.
 */
export const dynamic = "force-dynamic";

const away = (request: Request, state: "expired" | "invalid") => Response.redirect(new URL(`/mentoring/documents?state=${state}`, request.url), 303);

export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const link = readDocumentLinkToken((await params).token);
  const mentor = link && findMentor(link.mentor);
  if (!link || !mentor) return away(request, "invalid");
  if (link.until < todayKST()) return away(request, "expired");
  const found = (await readDocuments(mentor.slug, [link.id]).catch((e) => {
    console.error("[mentor document link]", e);
    return [];
  }))[0];
  if (!found) return away(request, "invalid");
  if (link.contact) await logDownload(mentor.slug, link.contact, found.doc.name).catch((e) => console.error("[mentor document link log]", e));
  return materialResponse({ ...found.doc, shared: false }, found.bytes, true);
}

/** 고객 기록에 '서류 내려받음'을 남긴다 (같은 날 같은 서류는 한 번만) */
async function logDownload(mentor: string, contactId: string, name: string) {
  const store = getStore();
  if (!store) return;
  const existing = (await store.listContacts(mentor)).find((s) => s.id === contactId);
  if (!existing) return;
  const at = todayKST();
  const text = `서류 내려받음: ${name}`;
  if (existing.logs.some((l) => l.at === at && l.text === text)) return;
  await store.saveContact({ id: existing.id, mentor, kind: existing.kind, email: existing.email, logs: [...existing.logs, { id: randomUUID(), at, text }].slice(-300) });
}
