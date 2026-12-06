import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { mentors } from "@/content/mentors";
import { teamKey } from "./config";
import type { PmfKind } from "./pmf";
import { getStore } from "./store";

/**
 * PMF 네트워크 로그인 링크: 이메일과 만료일에 서명한 주소. 링크 자체가 열쇠라 메일로만 보낸다.
 * 형식: {만료(초)}.{이메일 base64url}.{서명}
 */
const DAY = 24 * 60 * 60;
const LINK_DAYS = 30;
const local = globalThis as typeof globalThis & { onairPmfLinkKey?: Buffer };

function sign(email: string, expiry: string) {
  const key = process.env.MENTOR_LOGIN_SECRET || process.env.ADMIN_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  return createHmac("sha256", key || (local.onairPmfLinkKey ??= randomBytes(32))).update(JSON.stringify(["pmf-network", email, expiry])).digest("base64url");
}

export function pmfPath(email: string) {
  const e = teamKey(email);
  const expiry = String((Math.floor(Date.now() / 1000 / DAY) + LINK_DAYS) * DAY);
  return `/mentoring/pmf/${expiry}.${Buffer.from(e).toString("base64url")}.${sign(e, expiry)}`;
}

/** 링크가 맞으면 이메일, 아니면 null */
export function pmfEmailOf(token: string): string | null {
  const m = /^(\d{10})\.([A-Za-z0-9_-]{4,200})\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!m || Number(m[1]) <= Math.floor(Date.now() / 1000)) return null;
  const email = Buffer.from(m[2], "base64url").toString("utf8");
  if (!email.includes("@") || email.length > 120) return null;
  const want = Buffer.from(sign(email, m[1]));
  const got = Buffer.from(m[3]);
  return want.length === got.length && timingSafeEqual(want, got) ? email : null;
}

export type PmfPrefill = { kind: PmfKind; name: string; company: string; title: string; item: string; phone: string };

/**
 * 참여할 수 있는 사람인지: 멘토이거나, 어느 멘토의 프로젝트 명단·그룹 신청·예약에 있는 사람.
 * 맞으면 프로필에 미리 채울 값을 준다.
 */
export async function pmfEligible(rawEmail: string): Promise<PmfPrefill | null> {
  const email = teamKey(rawEmail);
  const mentor = mentors.find((m) => teamKey(m.email) === email);
  if (mentor) return { kind: "mentor", name: mentor.name, company: "온에어플래닛", title: mentor.title, item: "", phone: "" };
  const store = getStore();
  if (!store) return null;
  const projects = await store.listProjects();
  for (const p of projects) {
    const r = (p.roster ?? []).find((x) => teamKey(x.email) === email);
    if (r) return { kind: "mentee", name: r.name, company: r.company ?? "", title: "", item: r.item ?? "", phone: r.phone ?? "" };
  }
  for (const m of mentors) {
    const g = (await store.listGroupSignups(m.slug).catch(() => [])).find((x) => x.status === "confirmed" && teamKey(x.email) === email);
    if (g) return { kind: "mentee", name: g.name, company: g.company, title: "", item: g.item, phone: g.phone };
  }
  const b = (await store.listBookings()).find((x) => (x.status === "confirmed" || x.status === "requested") && teamKey(x.email) === email);
  if (b) return { kind: "mentee", name: b.name, company: b.org, title: "", item: "", phone: b.phone };
  return null;
}
