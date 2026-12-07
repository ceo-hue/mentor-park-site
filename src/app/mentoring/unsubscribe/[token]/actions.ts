"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { sameContact } from "@/lib/mentoring/contacts";
import { getStore } from "@/lib/mentoring/store";
import { readUnsubscribeToken } from "@/lib/mentoring/unsubscribe";

/** 수신거부 저장: 고객 목록에 '수신거부'로 남긴다 (없던 사람이면 새로 만든다) */
export async function unsubscribe(form: FormData) {
  const token = String(form.get("token") ?? "");
  const who = readUnsubscribeToken(token);
  const store = getStore();
  if (!who || !store) redirect("/");
  // 이메일을 바꾼 고객이면 예전 주소로 보낸 메일의 수신거부도 그 고객에 남긴다
  const existing = (await store.listContacts(who.mentor)).find((c) => sameContact(c, who.email));
  const at = new Date().toISOString();
  await store.saveContact({
    id: existing?.id ?? randomUUID(),
    mentor: who.mentor,
    kind: existing?.kind ?? "company",
    email: existing?.email ?? who.email.toLowerCase(),
    unsubscribed_at: existing?.unsubscribed_at ?? at,
    logs: [...(existing?.logs ?? []), { id: randomUUID(), at: at.slice(0, 10), text: "고객 메일 수신거부 (메일의 수신거부 링크)" }].slice(-300),
  });
  redirect(`/mentoring/unsubscribe/${token}?done=1`);
}
