import { teamKey, type Booking, type Project } from "./config";
import type { MentoringInquiry } from "./inquiries";

/**
 * 고객 관리: 거래처(기관 담당자)와 멘토링 받은 기업.
 * 프로젝트 참가자 명단·담당자·문의함·예약에서 자동으로 모으고, 멘토가 적은 메모·태그·상태(저장된 행)를 덧붙인다.
 * 같은 사람은 이메일로 합친다.
 */
export type ContactKind = "org" | "company";
export type ContactStatus = "lead" | "active" | "done";

/** 멘토가 직접 저장한 값 (자동으로 모인 사람도 고치면 이 행이 생긴다) */
export type StoredContact = {
  id: string;
  mentor: string;
  kind: ContactKind;
  email: string;
  org: string;
  person: string;
  title: string;
  phone: string;
  item: string;
  tags: string[];
  note: string;
  status: ContactStatus;
  created_at: string;
  updated_at: string;
};

export type ContactSource = "manual" | "roster" | "manager" | "inquiry" | "booking";
export type ContactProject = { id: string; name: string; role: "participant" | "manager"; booked: number; done: number; sessions: number; status: Project["status"] };

export type Contact = {
  key: string;
  id: string | null;
  kind: ContactKind;
  email: string;
  org: string;
  person: string;
  title: string;
  phone: string;
  item: string;
  tags: string[];
  note: string;
  status: ContactStatus;
  sources: ContactSource[];
  projects: ContactProject[];
  inquiries: number;
  lastActivity: string;
};

export const CONTACT_KIND_LABEL: Record<ContactKind, string> = { org: "기관(거래처)", company: "기업(멘티)" };
export const CONTACT_STATUS_LABEL: Record<ContactStatus, string> = { lead: "잠재", active: "진행 중", done: "완료" };
export const CONTACT_SOURCE_LABEL: Record<ContactSource, string> = { manual: "직접 등록", roster: "참가자 명단", manager: "담당자", inquiry: "문의", booking: "예약" };

type Draft = Omit<Contact, "status"> & { status: ContactStatus | null };

export function buildDirectory(input: { projects: Project[]; bookings: Booking[]; inquiries: MentoringInquiry[]; stored: StoredContact[] }): Contact[] {
  const map = new Map<string, Draft>();
  const touch = (email: string, kind: ContactKind, source: ContactSource, when: string) => {
    const key = teamKey(email);
    let c = map.get(key);
    if (!c) {
      c = { key, id: null, kind, email: email.trim(), org: "", person: "", title: "", phone: "", item: "", tags: [], note: "", status: null, sources: [], projects: [], inquiries: 0, lastActivity: when };
      map.set(key, c);
    }
    if (!c.sources.includes(source)) c.sources.push(source);
    if (when > c.lastActivity) c.lastActivity = when;
    return c;
  };
  const fill = (c: Draft, values: Partial<Pick<Contact, "org" | "person" | "title" | "phone" | "item">>) => {
    for (const [k, v] of Object.entries(values) as [keyof typeof values, string | undefined][]) if (v && !c[k]) c[k] = v;
  };
  const active = (b: Booking) => b.status === "requested" || b.status === "confirmed";

  for (const p of input.projects) {
    for (const m of p.managers ?? []) {
      if (!m.email) continue;
      const c = touch(m.email, "org", "manager", p.created_at);
      fill(c, { org: m.org, person: m.name, title: m.title });
      c.projects.push({ id: p.id, name: p.name, role: "manager", booked: 0, done: 0, sessions: p.sessions, status: p.status });
    }
    for (const r of p.roster ?? []) {
      if (!r.email) continue;
      const mine = input.bookings.filter((b) => b.project === p.id && teamKey(b.email) === teamKey(r.email) && active(b));
      const last = mine.map((b) => b.created_at).sort().at(-1) ?? p.created_at;
      const c = touch(r.email, "company", "roster", last);
      fill(c, { org: r.company, person: r.name, item: r.item, phone: r.phone });
      c.projects.push({ id: p.id, name: p.name, role: "participant", booked: mine.length, done: mine.filter((b) => b.session_done).length, sessions: p.sessions, status: p.status });
    }
  }
  // 명단에 없는 예약 (일반 멘토링 등)
  for (const b of input.bookings) {
    if (!active(b) && b.status !== "cancelled") continue;
    if (map.has(teamKey(b.email))) continue;
    const c = touch(b.email, "company", "booking", b.created_at);
    fill(c, { org: b.org, person: b.name, phone: b.phone });
  }
  for (const q of input.inquiries) {
    const existing = map.get(teamKey(q.email));
    const c = touch(q.email, existing?.kind ?? "company", "inquiry", q.created_at);
    fill(c, { org: q.organization, person: q.name, phone: q.phone });
    c.inquiries += 1;
  }
  // 멘토가 저장한 값이 우선
  for (const s of input.stored) {
    const c = touch(s.email, s.kind, "manual", s.updated_at);
    c.id = s.id;
    c.kind = s.kind;
    // 자동으로 모인 사람이면 '직접 등록' 표시는 빼고 출처만 남긴다
    if (c.sources.length > 1) c.sources = c.sources.filter((x) => x !== "manual");
    for (const k of ["org", "person", "title", "phone", "item"] as const) if (s[k]) c[k] = s[k];
    c.tags = s.tags ?? [];
    c.note = s.note ?? "";
    c.status = s.status;
  }
  return [...map.values()]
    .map((c) => ({ ...c, status: c.status ?? (c.projects.some((p) => p.status === "active") ? "active" : c.projects.length ? "done" : "lead") }) as Contact)
    .sort((a, b) => b.lastActivity.localeCompare(a.lastActivity));
}
