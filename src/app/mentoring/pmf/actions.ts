"use server";

import { randomUUID } from "node:crypto";
import { siteUrl } from "@/lib/mentoring/site";
import { revalidatePath } from "next/cache";
import { teamKey } from "@/lib/mentoring/config";
import { mailEnabled, mailPmfAccepted, mailPmfDeclined, mailPmfLink, mailPmfRequest } from "@/lib/mentoring/mail";
import { PMF_CAREER_MIN, PMF_DAILY_REQUESTS, PMF_FORMATS, PMF_LIMITS, type PmfFormat, type PmfMember } from "@/lib/mentoring/pmf";
import { pmfEligible, pmfEmailOf, pmfPath } from "@/lib/mentoring/pmf-access";
import { getStore } from "@/lib/mentoring/store";

export type PmfState = { error?: string; ok?: boolean; message?: string };
const EMAIL = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;
const text = (form: FormData, name: string, max: number) => String(form.get(name) ?? "").trim().slice(0, max);
const TABLE_HINT = "지금은 처리하지 못했습니다. 잠시 뒤 다시 시도해 주세요.";

const linkFor = async (email: string) => `${await siteUrl()}${pmfPath(email)}`;

/** 링크로 들어온 사람: 이메일과 (참여했다면) 프로필 */
async function me(form: FormData) {
  const email = pmfEmailOf(text(form, "token", 400));
  if (!email) return { error: "링크가 만료되었거나 올바르지 않습니다. PMF 네트워크 첫 화면에서 새 링크를 받아 주세요." } as const;
  const store = getStore();
  if (!store) return { error: "저장소가 연결되지 않았습니다." } as const;
  const members = await store.listPmfMembers();
  return { email, store, members, member: members.find((m) => m.email === email) ?? null } as const;
}
const person = (m: PmfMember) => ({ name: m.name, company: m.company, title: m.title, kind: m.kind, item: m.item, target: m.target });

/** 첫 화면: 이메일을 받아 개인 링크를 보낸다. 참여할 수 있는지는 밝히지 않는다 */
export async function requestPmfLink(_prev: PmfState, form: FormData): Promise<PmfState> {
  if (text(form, "website", 100)) return { ok: true, message: "메일을 확인해 주세요." }; // 자동 입력 방지
  const email = teamKey(text(form, "email", 120));
  if (!EMAIL.test(email)) return { error: "이메일 주소를 확인해 주세요." };
  if (!mailEnabled()) return { error: "지금은 메일을 보낼 수 없습니다. 담당 멘토에게 문의해 주세요." };
  const store = getStore();
  if (!store) return { error: "저장소가 연결되지 않았습니다." };
  const done: PmfState = { ok: true, message: `${email} 주소가 멘토링에 참여한 주소라면 개인 링크를 보냈습니다. 메일함(스팸함 포함)을 확인해 주세요.` };
  try {
    const member = (await store.listPmfMembers()).find((m) => m.email === email);
    const prefill = member ? null : await pmfEligible(email);
    if (!member && !prefill) return done;
    if (!(await store.allowPmfLink(email, 120))) return { ok: true, message: "방금 링크를 보냈습니다. 2분 뒤에 다시 요청할 수 있습니다." };
    await mailPmfLink({ to: email, name: member?.name ?? prefill?.name ?? "", url: await linkFor(email) });
  } catch (error) {
    console.error(error);
    return { error: TABLE_HINT };
  }
  return done;
}

/** 프로필 값 읽기 (참여·수정 공통) */
function readProfile(form: FormData) {
  const name = text(form, "name", PMF_LIMITS.name);
  const career = String(form.get("career") ?? "").trim().slice(0, PMF_LIMITS.career);
  const item = text(form, "item", PMF_LIMITS.item);
  if (!name) return { error: "이름을 적어 주세요." } as const;
  if (career.length < PMF_CAREER_MIN) return { error: `상세 경력을 ${PMF_CAREER_MIN}자 이상 적어 주세요. 다른 참여자가 경력을 보고 인터뷰를 요청합니다.` } as const;
  const formats = form.getAll("formats").map(String).filter((f): f is PmfFormat => (PMF_FORMATS as string[]).includes(f));
  return {
    values: {
      name,
      company: text(form, "company", PMF_LIMITS.company),
      title: text(form, "title", PMF_LIMITS.title),
      item,
      target: text(form, "target", PMF_LIMITS.target),
      career,
      ask: String(form.get("ask") ?? "").trim().slice(0, PMF_LIMITS.ask),
      offer: String(form.get("offer") ?? "").trim().slice(0, PMF_LIMITS.offer),
      formats: formats.length ? formats : (["remote"] as PmfFormat[]),
      phone: text(form, "phone", PMF_LIMITS.phone),
    },
  } as const;
}

/** 참여하기: 동의하고 프로필을 공개한다 */
export async function joinPmf(_prev: PmfState, form: FormData): Promise<PmfState> {
  const c = await me(form);
  if ("error" in c) return { error: c.error };
  if (form.get("consent") !== "on") return { error: "프로필 공개에 동의해야 참여할 수 있습니다." };
  const p = readProfile(form);
  if ("error" in p) return { error: p.error };
  try {
    const prefill = c.member ? null : await pmfEligible(c.email);
    if (!c.member && !prefill) return { error: "멘토링에 참여한 주소만 PMF 네트워크에 들어올 수 있습니다." };
    await c.store.savePmfMember({ id: c.member?.id ?? randomUUID(), email: c.email, kind: c.member?.kind ?? prefill!.kind, ...p.values, status: "active" });
  } catch (error) {
    console.error(error);
    return { error: TABLE_HINT };
  }
  revalidatePath("/mentoring/pmf/[token]", "page");
  return { ok: true };
}

/** 내 프로필 고치기 */
export async function savePmfProfile(_prev: PmfState, form: FormData): Promise<PmfState> {
  const c = await me(form);
  if ("error" in c) return { error: c.error };
  if (!c.member) return { error: "먼저 참여해 주세요." };
  const p = readProfile(form);
  if ("error" in p) return { error: p.error };
  try {
    await c.store.savePmfMember({ id: c.member.id, email: c.email, kind: c.member.kind, ...p.values });
  } catch (error) {
    console.error(error);
    return { error: TABLE_HINT };
  }
  revalidatePath("/mentoring/pmf/[token]", "page");
  return { ok: true, message: "저장했습니다." };
}

/** 잠시 쉬기(목록에서 숨김) · 다시 참여 */
export async function setPmfStatus(_prev: PmfState, form: FormData): Promise<PmfState> {
  const c = await me(form);
  if ("error" in c) return { error: c.error };
  if (!c.member) return { error: "먼저 참여해 주세요." };
  const status = text(form, "status", 10) === "paused" ? "paused" : "active";
  try {
    await c.store.savePmfMember({ id: c.member.id, email: c.email, kind: c.member.kind, name: c.member.name, status });
  } catch (error) {
    console.error(error);
    return { error: TABLE_HINT };
  }
  revalidatePath("/mentoring/pmf/[token]", "page");
  return { ok: true };
}

/** 연결 기록 공개 켜기 · 끄기 (본인만, 처음에는 꺼져 있다) */
export async function setPmfShareHistory(_prev: PmfState, form: FormData): Promise<PmfState> {
  const c = await me(form);
  if ("error" in c) return { error: c.error };
  if (!c.member) return { error: "먼저 참여해 주세요." };
  const share = text(form, "share", 5) === "on";
  try {
    await c.store.savePmfMember({ id: c.member.id, email: c.email, kind: c.member.kind, name: c.member.name, share_history: share });
  } catch (error) {
    console.error(error);
    return { error: TABLE_HINT };
  }
  revalidatePath("/mentoring/pmf/[token]", "page");
  return { ok: true, message: share ? "연결 기록을 공개했습니다. 공개한 참여자끼리 서로의 기록이 보입니다." : "연결 기록을 비공개로 바꿨습니다." };
}

/** 나가기: 프로필을 지우고, 답을 기다리는 요청은 닫는다 */
export async function leavePmf(_prev: PmfState, form: FormData): Promise<PmfState> {
  const c = await me(form);
  if ("error" in c) return { error: c.error };
  try {
    const now = new Date().toISOString();
    for (const r of await c.store.listPmfRequests(c.email)) {
      if (r.status !== "requested") continue;
      await c.store.updatePmfRequest(r.id, { status: r.from_email === c.email ? "cancelled" : "declined", decided_at: now });
    }
    await c.store.deletePmfMember(c.email);
  } catch (error) {
    console.error(error);
    return { error: TABLE_HINT };
  }
  revalidatePath("/mentoring/pmf/[token]", "page");
  return { ok: true };
}

/** 인터뷰 요청 보내기 (상대는 참여자 id로 고른다: 화면에 이메일을 보내지 않는다) */
export async function sendPmfRequest(_prev: PmfState, form: FormData): Promise<PmfState> {
  const c = await me(form);
  if ("error" in c) return { error: c.error };
  if (!c.member || c.member.status !== "active") return { error: "참여 중일 때만 요청할 수 있습니다." };
  const target = c.members.find((m) => m.id === text(form, "to", 40));
  if (!target || target.status !== "active") return { error: "지금은 요청을 받지 않는 참여자입니다." };
  if (target.email === c.email) return { error: "나에게는 요청할 수 없습니다." };
  const message = String(form.get("message") ?? "").trim().slice(0, PMF_LIMITS.message);
  if (message.length < 10) return { error: "어떤 이야기를 나누고 싶은지 10자 이상 적어 주세요." };
  try {
    const mine = await c.store.listPmfRequests(c.email);
    const between = mine.filter((r) => (r.from_email === target.email || r.to_email === target.email) && (r.status === "requested" || r.status === "accepted"));
    if (between.some((r) => r.status === "accepted")) return { error: "이미 연결된 참여자입니다. '연결됨'에서 연락처를 확인해 주세요." };
    if (between.some((r) => r.from_email === c.email)) return { error: "이미 답을 기다리는 요청이 있습니다." };
    if (between.length) return { error: "이 참여자가 먼저 요청을 보냈습니다. '받은 요청'에서 답해 주세요." };
    const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    if (mine.filter((r) => r.from_email === c.email && r.created_at > dayAgo).length >= PMF_DAILY_REQUESTS) return { error: `요청은 하루에 ${PMF_DAILY_REQUESTS}건까지 보낼 수 있습니다.` };
    await c.store.createPmfRequest({ id: randomUUID(), from_email: c.email, to_email: target.email, message });
    await mailPmfRequest({ to: target.email, toName: target.name, from: person(c.member), message, url: await linkFor(target.email) }).catch((e) => console.error(e));
  } catch (error) {
    console.error(error);
    return { error: TABLE_HINT };
  }
  revalidatePath("/mentoring/pmf/[token]", "page");
  return { ok: true, message: `${target.name}님에게 요청을 보냈습니다. 수락하면 메일로 연락처를 알려 드립니다.` };
}

/** 받은 요청에 답하기: 수락하면 두 사람에게 서로의 연락처를 보낸다 */
export async function answerPmfRequest(_prev: PmfState, form: FormData): Promise<PmfState> {
  const c = await me(form);
  if ("error" in c) return { error: c.error };
  if (!c.member) return { error: "먼저 참여해 주세요." };
  const accept = text(form, "decision", 10) === "accept";
  try {
    const r = (await c.store.listPmfRequests(c.email)).find((x) => x.id === text(form, "request", 40));
    if (!r || r.to_email !== c.email) return { error: "요청을 찾지 못했습니다. 새로고침해 주세요." };
    if (r.status !== "requested") return { error: "이미 답했거나 취소된 요청입니다." };
    const from = c.members.find((m) => m.email === r.from_email);
    const reply = accept ? "" : text(form, "reply", PMF_LIMITS.reply);
    await c.store.updatePmfRequest(r.id, { status: accept ? "accepted" : "declined", reply, decided_at: new Date().toISOString() });
    if (from) {
      if (accept) {
        await Promise.all([
          mailPmfAccepted({ to: from.email, toName: from.name, other: person(c.member), email: c.email, phone: c.member.phone, requester: true, url: await linkFor(from.email) }),
          mailPmfAccepted({ to: c.email, toName: c.member.name, other: person(from), email: from.email, phone: from.phone, requester: false, url: await linkFor(c.email) }),
        ]).catch((e) => console.error(e));
      } else {
        await mailPmfDeclined({ to: from.email, toName: from.name, otherName: c.member.name, reply, url: await linkFor(from.email) }).catch((e) => console.error(e));
      }
    }
  } catch (error) {
    console.error(error);
    return { error: TABLE_HINT };
  }
  revalidatePath("/mentoring/pmf/[token]", "page");
  return { ok: true };
}

/** 보낸 요청 취소 (답을 기다리는 동안만) */
export async function cancelPmfRequest(_prev: PmfState, form: FormData): Promise<PmfState> {
  const c = await me(form);
  if ("error" in c) return { error: c.error };
  try {
    const r = (await c.store.listPmfRequests(c.email)).find((x) => x.id === text(form, "request", 40));
    if (!r || r.from_email !== c.email || r.status !== "requested") return { error: "취소할 수 없는 요청입니다." };
    await c.store.updatePmfRequest(r.id, { status: "cancelled", decided_at: new Date().toISOString() });
  } catch (error) {
    console.error(error);
    return { error: TABLE_HINT };
  }
  revalidatePath("/mentoring/pmf/[token]", "page");
  return { ok: true };
}
