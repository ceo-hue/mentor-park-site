"use server";

import { revalidatePath } from "next/cache";
import { randomBytes } from "node:crypto";
import { findMentor } from "@/content/mentors";
import { mentorLoginEmail } from "@/lib/mentoring/auth";
import { teamKey } from "@/lib/mentoring/config";
import { mailEnabled, mailOperatorProgramNotice, mailProgramNotice } from "@/lib/mentoring/mail";
import { site } from "@/lib/mentoring/mails/layout";
import { orgAccount, orgSession } from "@/lib/mentoring/org-access";
import { getStore, mentorsReady, missingTable } from "@/lib/mentoring/store";
import { allEvents, customKey, eventFromDraft, newEventSlug, type CustomEventRecord } from "@/lib/site/custom-events";
import { firstPublish, reconcileInvites, reviewAfterEdit, type MentorInvite, type OrgAccount } from "@/lib/site/org-programs";
import { posterKey, type SiteOverrideData } from "@/lib/site/overrides";
import { imageMime, POSTER_MAX } from "@/lib/site/poster";
import { siteSettings } from "@/lib/site/settings";
import type { MentorEvent } from "@/content/events";

/** 기관 워크스페이스의 프로그램 만들기 · 고치기 · 포스터. 운영자가 승인한 기관 계정만 쓴다 */
export type OrgProgramResult = { ok?: boolean; error?: string; message?: string; slug?: string; poster?: string };

type Store = NonNullable<ReturnType<typeof getStore>>;
type Ready = { store: Store; email: string; account: OrgAccount };

async function ready(): Promise<{ error: string } | Ready> {
  const raw = await orgSession();
  if (!raw) return { error: "로그인이 끝났습니다. 다시 로그인해 주세요." };
  const email = teamKey(raw);
  const account = await orgAccount(email);
  if (!account) return { error: "프로그램을 열 수 있는 기관 계정이 아닙니다. 운영자에게 기관 승인을 요청해 주세요." };
  const store = getStore();
  if (!store) return { error: "지금은 저장하지 못합니다. 잠시 뒤 다시 해 주세요." };
  return { store, email, account };
}

/** 이 기관이 연 프로그램 기록 (남의 것이면 null) */
async function ownRecord(email: string, slug: string): Promise<CustomEventRecord | null> {
  const record = (await siteSettings(true)).events.get(customKey(String(slug ?? "")))?.custom;
  return record?.owner && teamKey(record.owner.email) === email ? record : null;
}

function refresh() {
  revalidatePath("/mentoring/org");
  revalidatePath("/mentoring/site");
  revalidatePath("/mentoring/admin");
  revalidatePath("/onair");
  revalidatePath("/events/[slug]", "page");
}

async function guarded<T extends OrgProgramResult>(work: () => Promise<T>): Promise<T | OrgProgramResult> {
  try {
    const out = await work();
    await siteSettings(true);
    refresh();
    return out;
  } catch (e) {
    if (missingTable(e)) return { error: "저장할 표가 아직 없습니다. 운영자에게 알려 주세요." };
    console.error("[org program]", e);
    return { error: "저장하지 못했습니다. 잠시 뒤 다시 해 주세요." };
  }
}

const title = (e: MentorEvent) => [e.titleLead, e.title, e.subtitle].filter(Boolean).join(" ");

/** 초대 메일: 멘토 오피스에서 수락 · 거절한다 */
async function mailInvites(event: MentorEvent, fresh: readonly MentorInvite[], account: OrgAccount) {
  if (!fresh.length || !mailEnabled()) return 0;
  await mentorsReady();
  let sent = 0;
  for (const inv of fresh) {
    const m = findMentor(inv.mentor);
    const to = m ? mentorLoginEmail(m) : null;
    if (!m || !to) continue;
    try {
      await mailProgramNotice({
        to,
        name: `${m.name} 멘토`,
        subject: `${account.org} · ${title(event)} ${inv.role === "speaker" ? "연사" : "멘토"} 초대`,
        title: "프로그램 초대",
        text: `${account.org}에서 '${title(event)}' 프로그램의 ${inv.role === "speaker" ? "연사" : "멘토단"}로 초대했습니다.\n일정은 ${event.date}${event.until ? ` – ${event.until}` : ""}입니다.\n\n멘토 오피스에서 내용을 보고 수락하거나 거절할 수 있습니다. 수락하면 프로그램 페이지에 멘토님이 보입니다.`,
        url: `${site()}/mentoring/admin?mentor=${encodeURIComponent(m.slug)}`,
        button: "멘토 오피스에서 답하기",
      });
      sent++;
    } catch (e) {
      console.error("[org program invite mail]", e);
    }
  }
  return sent;
}

async function tellOperator(event: MentorEvent, account: OrgAccount, kind: "review" | "published" | "edited") {
  if (!mailEnabled()) return;
  const what = kind === "review" ? "검토를 요청했습니다" : kind === "published" ? "신뢰 기관이라 바로 게시했습니다" : "검토 뒤 다시 고쳐 검토를 요청했습니다";
  await mailOperatorProgramNotice({
    subject: `기관 프로그램 ${kind === "published" ? "게시" : "검토 요청"} · ${title(event)}`,
    title: "기관 프로그램",
    text: `${account.org} ${account.name} 님이 '${title(event)}' 프로그램을 만들고 ${what}.\n사이트 관리 → 프로그램 탭에서 내용을 확인해 주세요.`,
    url: `${site()}/mentoring/site?tab=events`,
    button: "사이트 관리 열기",
  }).catch((e) => console.error("[org program operator mail]", e));
}

/** 기관이 프로그램을 만들거나 고친다. 고른 멘토는 초대되고, 수락해야 프로그램에 들어간다 */
export async function saveOrgProgram(slug: string | null, draft: unknown): Promise<OrgProgramResult> {
  const r = await ready();
  if ("error" in r) return r;
  const settings = await siteSettings(true);
  const now = new Date().toISOString();
  const before = slug ? await ownRecord(r.email, slug) : null;
  if (slug && !before) return { error: "이 기관이 연 프로그램만 고칠 수 있습니다." };

  const made = eventFromDraft(draft, slug ?? "x");
  if ("error" in made) return made;
  const inv = reconcileInvites(before?.invites ?? [], { mentors: made.event.mentors, speakers: made.event.speakers }, now);
  const joined = new Set([...inv.mentors, ...inv.speakers]);
  const rawHosts = (draft as { hosts?: unknown } | null)?.hosts;
  const noHosts = !Array.isArray(rawHosts) || !rawHosts.some((h) => String(h ?? "").trim());
  const shaped = {
    ...made.event,
    mentors: inv.mentors,
    speakers: inv.speakers,
    // 수락하지 않은 멘토는 시간표 연사로 보이지 않는다
    sessions: made.event.sessions.map((s) => (s.speaker && !joined.has(s.speaker) ? { ...s, speaker: undefined } : s)),
    hosts: noHosts ? [r.account.org] : made.event.hosts,
  };

  if (before && slug) {
    const { review, reopen } = reviewAfterEdit(before.review, r.account.trusted, now);
    const event = { ...shaped, slug, poster: before.event.poster };
    const res = await guarded(async () => {
      await r.store.saveSiteOverride("event", customKey(slug), { custom: { ...before, event, review, invites: inv.invites, updated_by: `org:${r.email}`, updated_at: now } });
      if (reopen) {
        const row = (await siteSettings(true)).events.get(slug) ?? {};
        await r.store.saveSiteOverride("event", slug, { ...row, hidden: true });
      }
      return { ok: true, slug } as OrgProgramResult;
    });
    if (!res.ok) return res;
    const sent = await mailInvites(event, inv.fresh, r.account);
    if (reopen) await tellOperator(event, r.account, "edited");
    return { ok: true, slug, message: `저장했습니다.${reopen ? " 운영자 검토 뒤 다시 게시됩니다." : ""}${sent ? ` 멘토 ${sent}명에게 초대 메일을 보냈습니다.` : ""}` };
  }

  const taken = (s: string) => allEvents(settings).some((e) => e.slug === s) || settings.events.has(customKey(s)) || settings.events.has(s);
  const picked = newEventSlug((draft as { slug?: unknown } | null)?.slug, shaped.date, randomBytes(3).toString("hex"), taken);
  if ("error" in picked) return picked;
  const event = { ...shaped, slug: picked.slug };
  const publish = firstPublish(r.account.trusted, now);
  const owner = { kind: "org" as const, email: r.email, name: r.account.name, org: r.account.org };
  const row: SiteOverrideData = {
    ...(publish.hidden ? { hidden: true } : {}),
    // 만든 기관 담당자는 이 프로그램 현황을 본다
    reporters: [{ name: r.account.name, email: r.email, ...(r.account.org ? { org: r.account.org } : {}), ...(r.account.title ? { title: r.account.title } : {}), at: now }],
  };
  const res = await guarded(async () => {
    await r.store.saveSiteOverride("event", customKey(event.slug), { custom: { event, created_by: `org:${r.email}`, created_at: now, updated_by: `org:${r.email}`, updated_at: now, owner, review: publish.review, invites: inv.invites } });
    await r.store.saveSiteOverride("event", event.slug, row);
    return { ok: true, slug: event.slug } as OrgProgramResult;
  });
  if (!res.ok) return res;
  const sent = await mailInvites(event, inv.fresh, r.account);
  await tellOperator(event, r.account, publish.hidden ? "review" : "published");
  return {
    ok: true,
    slug: event.slug,
    message: `${publish.hidden ? "프로그램을 만들었습니다. 운영자가 검토하고 승인하면 게시됩니다." : "프로그램을 만들고 바로 게시했습니다."}${sent ? ` 멘토 ${sent}명에게 초대 메일을 보냈습니다.` : ""}`,
  };
}

/** 기관 프로그램 포스터 올리기 */
export async function uploadOrgPoster(slug: string, form: FormData): Promise<OrgProgramResult> {
  const r = await ready();
  if ("error" in r) return r;
  const record = await ownRecord(r.email, slug);
  if (!record) return { error: "이 기관이 연 프로그램에만 포스터를 올릴 수 있습니다." };
  const file = form.get("poster");
  if (!(file instanceof File) || !file.size) return { error: "올릴 그림을 골라 주세요." };
  if (file.size > POSTER_MAX) return { error: "그림이 너무 큽니다. 더 작은 그림으로 올려 주세요." };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = imageMime(bytes);
  if (!mime) return { error: "JPG · PNG · WEBP 그림만 올릴 수 있습니다." };
  const at = new Date().toISOString();
  const poster = `/events/${slug}/poster?v=${Date.parse(at).toString(36)}`;
  return guarded(async () => {
    await r.store.saveSiteOverride("event", posterKey(slug), { image: { mime, data: Buffer.from(bytes).toString("base64"), size: bytes.length, at } });
    await r.store.saveSiteOverride("event", customKey(slug), { custom: { ...record, event: { ...record.event, poster }, updated_by: `org:${r.email}`, updated_at: at } });
    return { ok: true, poster, message: "포스터를 올렸습니다." };
  });
}

/** 기관 프로그램 포스터 내리기 */
export async function removeOrgPoster(slug: string): Promise<OrgProgramResult> {
  const r = await ready();
  if ("error" in r) return r;
  const record = await ownRecord(r.email, slug);
  if (!record) return { error: "이 기관이 연 프로그램만 바꿀 수 있습니다." };
  return guarded(async () => {
    await r.store.saveSiteOverride("event", customKey(slug), { custom: { ...record, event: { ...record.event, poster: "" }, updated_by: `org:${r.email}`, updated_at: new Date().toISOString() } });
    await r.store.saveSiteOverride("event", posterKey(slug), null);
    return { ok: true, message: "포스터를 내렸습니다." };
  });
}
