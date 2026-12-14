"use server";

import { randomUUID } from "node:crypto";
import { siteUrl } from "@/lib/mentoring/site";
import { revalidatePath } from "next/cache";
import QRCode from "qrcode";
import { findMentor, mentors } from "@/content/mentors";
import { canManageMentor } from "@/lib/mentoring/auth";
import { MAX_PROFILE_MENTORS, CAMPAIGN_LABEL, MAX_ARTICLES, MAX_CAMPAIGN_RECIPIENTS, MAX_REQUEST_ITEMS, type CampaignInput, type CampaignKind } from "@/lib/mentoring/campaign";
import { buildDirectory, followUpPatch, type Contact } from "@/lib/mentoring/contacts";
import { todayKST } from "@/lib/mentoring/config";
import { buildCampaign, mailEnabled, maybeSchedule, sendMail, type CampaignOffer } from "@/lib/mentoring/mail";
import { NIGHT_PROMO_ERROR, nightKST, parseSendAt, whenLabel } from "@/lib/mentoring/mailQueue";
import { getStore, ifMissing, mentorsReady } from "@/lib/mentoring/store";
import { unsubscribeToken } from "@/lib/mentoring/unsubscribe";
import { readDocuments } from "@/lib/mentoring/document-storage";
import { documentLinkToken, documentLinkUntil } from "@/lib/mentoring/document-links";
import { fileSize, MAX_DOCUMENT_RECIPIENTS, MAX_DOCUMENTS, MAX_MAIL_DOCUMENT_BYTES } from "@/lib/mentoring/documents";
import type { MailAttachment } from "@/lib/mentoring/mail";

type SendResult = { error?: string; sent?: string[]; failed?: string[]; skipped?: string[]; test?: boolean; scheduled?: string };
const KINDS: CampaignKind[] = ["webzine", "profile", "proposal", "qr", "docs", "request"];

/** 서류 메일: 고른 서류를 읽어 첨부로 만든다. 고르지 않았거나 너무 크면 오류 문구 */
async function docsFor(mentorSlug: string, input: CampaignInput): Promise<{ files?: { id: string; name: string; size: number }[]; attachments: MailAttachment[]; error?: string }> {
  if (input.kind !== "docs") return { attachments: [] };
  if (!input.docs.ids.length) return { attachments: [], error: "보낼 서류를 하나 이상 골라 주세요." };
  const found = await readDocuments(mentorSlug, input.docs.ids).catch((e) => {
    console.error("[mentoring docs read]", e);
    return null;
  });
  if (!found) return { attachments: [], error: "서류를 불러오지 못했습니다. 잠시 후 다시 해 주세요." };
  if (!found.length) return { attachments: [], error: "고른 서류를 찾지 못했습니다. 설정 탭에서 서류를 확인해 주세요." };
  const total = found.reduce((n, f) => n + f.bytes.length, 0);
  if (total > MAX_MAIL_DOCUMENT_BYTES) return { attachments: [], error: `첨부 합계가 ${fileSize(total)}입니다. 한 통에 ${fileSize(MAX_MAIL_DOCUMENT_BYTES)}까지 보낼 수 있으니 나눠서 보내 주세요.` };
  return { files: found.map((f) => ({ id: f.doc.id, name: f.doc.name, size: f.doc.size })), attachments: found.map((f) => ({ filename: f.doc.name, content: f.bytes })) };
}
/** 서류 카드의 다운로드 버튼 링크 (contact: 내려받으면 기록할 고객 id, 테스트·미리보기는 빈 값) */
const linked = (files: { id: string; name: string; size: number }[] | undefined, mentor: string, site: string, contact: string, until: string) =>
  files?.map((f) => ({ ...f, url: `${site}/mentoring/documents/${documentLinkToken({ mentor, id: f.id, contact, until })}` }));
const t = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const url = (v: unknown) => {
  const s = t(v, 500);
  return /^https?:\/\/\S+$/i.test(s) ? s : "";
};


/** 화면에서 받은 값을 길이·형식에 맞게 정리 */
function clean(raw: CampaignInput): CampaignInput | null {
  if (!raw || !KINDS.includes(raw.kind)) return null;
  return {
    kind: raw.kind,
    subject: t(raw.subject, 150).replace(/[\r\n]/g, " "),
    message: t(raw.message, 3000),
    promo: raw.promo === true,
    webzine: {
      title: t(raw.webzine?.title, 120),
      intro: t(raw.webzine?.intro, 2000),
      articles: (Array.isArray(raw.webzine?.articles) ? raw.webzine.articles : []).slice(0, MAX_ARTICLES).map((a) => ({ title: t(a?.title, 120), body: t(a?.body, 2000), link: url(a?.link) })),
    },
    proposal: { offerId: t(raw.proposal?.offerId, 40) },
    qr: { url: url(raw.qr?.url), label: t(raw.qr?.label, 80) },
    docs: { ids: [...new Set((Array.isArray(raw.docs?.ids) ? raw.docs.ids : []).map((id) => t(id, 40)).filter((id) => /^[0-9a-f-]{36}$/.test(id)))].slice(0, MAX_DOCUMENTS) },
    request: {
      items: [...new Set((Array.isArray(raw.request?.items) ? raw.request.items : []).map((x) => t(x, 100).replace(/[\r\n]/g, " ")).filter(Boolean))].slice(0, MAX_REQUEST_ITEMS),
      // 지난 날짜나 형식이 틀린 기한은 '준비되는 대로'로 둔다
      due: /^\d{4}-\d{2}-\d{2}$/.test(t(raw.request?.due, 10)) && t(raw.request?.due, 10) >= todayKST() ? t(raw.request?.due, 10) : "",
    },
    // 소개할 멘토: 명단에 있는 멘토만, 겹치지 않게, 정해진 수까지 (비면 보내는 멘토)
    profile: { mentors: [...new Set((Array.isArray(raw.profile?.mentors) ? raw.profile.mentors : []).map((s) => t(s, 80)).filter((s) => findMentor(s)))].slice(0, MAX_PROFILE_MENTORS) },
  };
}

/** 자료 요청: 보낸 고객의 다음 연락을 회신 기한으로 잡는다 (이미 더 이른 연락이 잡혀 있으면 그대로) */
function requestFollowUp(input: CampaignInput) {
  if (input.kind !== "request" || !input.request.due) return null;
  return { at: input.request.due, text: `자료 회신 확인: ${input.request.items.join(", ")}`.slice(0, 200) };
}

/** 부르는 말: 이름 + 직책 + 님 (기업 대표는 직책이 없으면 대표님) */
const callOf = (c: Pick<Contact, "person" | "title" | "org" | "kind">) =>
  c.person ? `${c.person}${c.title ? ` ${c.title}` : c.kind === "company" ? " 대표" : ""}님` : `${c.org || "고객"} 담당자님`;

const LOAD_ERROR = "고객 목록을 불러오지 못했습니다. 잠시 후 다시 해 주세요.";
const loadFailed = (e: unknown) => {
  console.error("[mentoring campaign load]", e);
  return false as const;
};

async function load(mentorSlug: string) {
  const store = getStore();
  if (!store) return null;
  // 회신 주소(멘토 채널 이메일)가 최신이도록 먼저 읽는다
  await mentorsReady();
  const [projects, bookings, inquiries, stored] = await Promise.all([
    store.listProjects(mentorSlug),
    store.listBookings(mentorSlug),
    store.listMentoringInquiries(mentorSlug).catch(ifMissing([])),
    store.listContacts(mentorSlug).catch(ifMissing([])),
  ]);
  return { store, stored, directory: buildDirectory({ projects, bookings, inquiries, stored }) };
}

/** 제안서 메일에 넣을 문서 요약과 링크 */
async function offerFor(mentorSlug: string, input: CampaignInput, site: string): Promise<CampaignOffer | undefined | null> {
  if (input.kind !== "proposal") return undefined;
  const store = getStore();
  const offer = store ? (await store.listOffers(mentorSlug).catch(ifMissing([]))).find((o) => o.id === input.proposal.offerId) : null;
  if (!offer) return null;
  return {
    offer,
    url: `${site}/mentoring/offer/${offer.token}`,
    profiles: offer.profiles.map((s) => mentors.find((m) => m.slug === s)).filter((m): m is NonNullable<typeof m> => Boolean(m)).map((m) => ({ slug: m.slug, name: m.name })),
  };
}

/** 미리보기: 첫 번째 받는 사람(없으면 예시)으로 그린다 */
export async function previewCampaign(mentorSlug: string, raw: CampaignInput, email?: string): Promise<{ html?: string; subject?: string; error?: string }> {
  const mentor = findMentor(mentorSlug);
  if (!mentor || !(await canManageMentor(mentor.slug))) return { error: "권한이 없습니다." };
  const input = clean(raw);
  if (!input) return { error: "내용을 다시 확인해 주세요." };
  if (input.kind === "qr" && !input.qr.url) return { error: "링크를 http:// 또는 https://로 시작하는 주소로 넣어 주세요." };
  const data = await load(mentor.slug).catch(loadFailed);
  if (data === false) return { error: LOAD_ERROR };
  const c = data?.directory.find((x) => x.email.toLowerCase() === (email ?? "").toLowerCase());
  const site = await siteUrl();
  const offer = await offerFor(mentor.slug, input, site);
  if (offer === null) return { error: "보낼 제안서를 골라 주세요." };
  const docs = await docsFor(mentor.slug, input);
  if (docs.error) return { error: docs.error };
  const qr = input.kind === "qr" ? await QRCode.toBuffer(input.qr.url, { width: 480, margin: 2 }) : undefined;
  const until = documentLinkUntil();
  const mail = await buildCampaign(input, { mentor: mentor.slug, call: c ? callOf(c) : "홍길동 대표님" }, { site, unsubscribe: `${site}/mentoring/unsubscribe/preview` }, qr, offer, linked(docs.files, mentor.slug, site, "", until), until);
  return { subject: mail.subject, html: qr ? mail.html.replace("cid:campaign-qr", `data:image/png;base64,${qr.toString("base64")}`) : mail.html };
}

/** 보내기: 고른 고객에게 한 통씩 (수신거부한 사람은 빼고), 보낸 사람마다 기록을 남긴다. test면 멘토 본인에게 한 통 */
export async function sendCampaign(mentorSlug: string, raw: CampaignInput, emails: string[], test: boolean, sendAt?: string): Promise<SendResult> {
  const mentor = findMentor(mentorSlug);
  if (!mentor || !(await canManageMentor(mentor.slug))) return { error: "권한이 없습니다. 다시 로그인해 주세요." };
  if (!mailEnabled()) return { error: "이 서버에 메일 발송 설정이 필요합니다." };
  const input = clean(raw);
  if (!input) return { error: "내용을 다시 확인해 주세요." };
  if (input.kind === "qr" && !input.qr.url) return { error: "링크를 http:// 또는 https://로 시작하는 주소로 넣어 주세요." };
  if (input.kind === "webzine" && !input.webzine.articles.some((a) => a.title || a.body)) return { error: "웹진 기사를 하나 이상 써 주세요." };
  if (input.kind === "request" && !input.request.items.length) return { error: "요청할 자료를 하나 이상 적어 주세요." };
  const data = await load(mentor.slug).catch(loadFailed);
  if (data === false) return { error: LOAD_ERROR };
  if (!data) return { error: "저장소가 연결되지 않았습니다." };
  const next = requestFollowUp(input);
  const wanted = new Set((Array.isArray(emails) ? emails : []).map((e) => String(e).toLowerCase()));
  const chosen = data.directory.filter((c) => wanted.has(c.email.toLowerCase()));
  if (!chosen.length) return { error: "받을 사람을 한 명 이상 골라 주세요." };
  if (!test && chosen.length > MAX_CAMPAIGN_RECIPIENTS) return { error: `한 번에 ${MAX_CAMPAIGN_RECIPIENTS}명까지 보낼 수 있습니다. 나눠서 보내 주세요.` };
  const when = test ? { at: null } : parseSendAt(sendAt);
  if (when.error) return { error: when.error };
  if (when.at && input.promo && nightKST(when.at)) return { error: NIGHT_PROMO_ERROR };
  const batch = randomUUID();

  const site = await siteUrl();
  const offer = await offerFor(mentor.slug, input, site);
  if (offer === null) return { error: "보낼 제안서를 골라 주세요." };
  if (input.kind === "docs" && !test && chosen.length > MAX_DOCUMENT_RECIPIENTS) return { error: `서류 메일은 첨부가 커서 한 번에 ${MAX_DOCUMENT_RECIPIENTS}명까지 보낼 수 있습니다. 나눠서 보내 주세요.` };
  const docs = await docsFor(mentor.slug, input);
  if (docs.error) return { error: docs.error };
  const qr = input.kind === "qr" ? await QRCode.toBuffer(input.qr.url, { width: 480, margin: 2 }) : undefined;
  if (test) {
    const c = chosen[0];
    const until = documentLinkUntil();
    const mail = await buildCampaign(input, { mentor: mentor.slug, call: callOf(c) }, { site, unsubscribe: `${site}/mentoring/unsubscribe/${unsubscribeToken(mentor.slug, c.email)}` }, qr, offer, linked(docs.files, mentor.slug, site, "", until), until);
    const ok = await sendMail(mentor.email, `[테스트] ${mail.subject}`, mail.html, [...mail.attachments, ...docs.attachments]);
    return ok ? { sent: [`${callOf(c)} 예시 (테스트 → ${mentor.email})`], test: true } : { error: "테스트 메일을 보내지 못했습니다." };
  }

  const sent: string[] = [];
  const failed: string[] = [];
  const skipped: string[] = [];
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
  // 다운로드 링크 기한: 실제로 보내는 날(예약이면 예약한 날)부터 30일
  const until = documentLinkUntil(when.at ? new Date(when.at) : new Date());
  for (const c of chosen) {
    const name = c.org ? `${c.org} ${c.person}`.trim() : c.person || c.email;
    if (c.unsubscribed) {
      skipped.push(name);
      continue;
    }
    // 고객 기록 id를 먼저 정해 다운로드 링크에 담는다 (내려받으면 이 고객 기록에 남긴다)
    const existing = data.stored.find((s) => s.email.toLowerCase() === c.email.toLowerCase());
    const contactId = existing?.id ?? randomUUID();
    const mail = await buildCampaign(input, { mentor: mentor.slug, call: callOf(c) }, { site, unsubscribe: `${site}/mentoring/unsubscribe/${unsubscribeToken(mentor.slug, c.email)}` }, qr, offer, linked(docs.files, mentor.slug, site, contactId, until), until);
    const asked = input.kind === "request" ? `${input.request.items.join(", ")}${input.request.due ? ` (기한 ${input.request.due})` : ""} · ` : "";
    const text = `${CAMPAIGN_LABEL[input.kind]} 메일 발송: ${offer ? `${offer.offer.title} · ` : ""}${docs.files ? `${docs.files.map((f) => f.name).join(", ")} · ` : ""}${asked}${mail.subject}`;
    // 예약이면 고객 기록(과 자료 요청의 다음 연락)은 실제로 보낼 때 남긴다
    const hold = when.at
      ? { mentor: mentor.slug, source: "campaign" as const, label: name, sendAt: when.at, batch, effects: [{ t: "contact-log" as const, id: contactId, kind: c.kind, email: c.email, org: c.org, person: c.person, title: c.title, phone: c.phone, item: c.item, text, ...(next ? { next } : {}) }] }
      : null;
    const ok = await maybeSchedule(hold, () => sendMail(c.email, mail.subject, mail.html, [...mail.attachments, ...docs.attachments], mentor.email));
    (ok ? sent : failed).push(name);
    if (!ok || when.at) continue;
    // 고객 기록에 남긴다 (처음이면 자동으로 모인 이름·연락처와 함께 저장)
    const log = { id: randomUUID(), at: today, text };
    await data.store
      .saveContact({
        id: contactId,
        mentor: mentor.slug,
        kind: c.kind,
        email: c.email.toLowerCase(),
        ...(existing ? {} : { org: c.org, person: c.person, title: c.title, phone: c.phone, item: c.item }),
        logs: [...(existing?.logs ?? []), log].slice(-300),
        ...followUpPatch(existing, next),
      })
      .catch((e) => console.error(e));
  }
  revalidatePath("/mentoring/admin");
  return { sent, failed, skipped, ...(when.at ? { scheduled: whenLabel(when.at) } : {}) };
}
