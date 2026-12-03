import { teamKey, type Booking, type Project } from "./config";
import { INQUIRY_KIND_LABEL, type MentoringInquiry } from "./inquiries";

/**
 * 고객 관리: 거래처(기관 담당자)와 멘토링 받은 기업.
 * 프로젝트 참가자 명단·담당자·문의함·예약에서 자동으로 모으고, 같은 사람은 이메일로 합친다.
 * 멘토가 남긴 '만난 곳·주요 특징·기록'과 자동으로 생기는 기록(참여·예약·진행·문의)을 함께 보여 준다.
 */
export type ContactKind = "org" | "company";
/** 멘토가 날짜와 함께 남기는 기록 */
export type ContactLog = { id: string; at: string; text: string };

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
  /** 어디서 만났는지 (예: 관악중소벤처진흥원 IR 컨설팅 프로그램) */
  met: string;
  /** 주요 특징 (사람·기관의 성향, 관심사, 일하는 방식 등) */
  traits: string;
  /** 명함 정보: 주소 · 전문분야·전문성 · 내선번호 */
  address: string;
  expertise: string;
  extension: string;
  /** 안내·홍보 메일 수신거부 시각 (null이면 받음) */
  unsubscribed_at: string | null;
  logs: ContactLog[];
  created_at: string;
  updated_at: string;
};

export type ContactSource = "manual" | "roster" | "manager" | "inquiry" | "booking";
export type ContactProject = {
  id: string;
  name: string;
  role: "participant" | "manager";
  booked: number;
  done: number;
  sessions: number;
  status: Project["status"];
  /** 함께한 기간: 시작(프로젝트 등록일 또는 첫 예약) ~ 끝(완료일, 진행 중이면 null) */
  from: string;
  until: string | null;
};
/** 기록 한 줄: auto는 시스템이 만든 것, log는 멘토가 남긴 것 */
export type ContactEvent = { at: string; text: string; kind: "auto" | "log"; logId?: string };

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
  met: string;
  traits: string;
  address: string;
  expertise: string;
  extension: string;
  unsubscribed: boolean;
  sources: ContactSource[];
  projects: ContactProject[];
  inquiries: number;
  events: ContactEvent[];
  firstSeen: string;
  lastActivity: string;
};

export const CONTACT_KIND_LABEL: Record<ContactKind, string> = { org: "기관(거래처)", company: "기업(멘티)" };
export const CONTACT_SOURCE_LABEL: Record<ContactSource, string> = { manual: "직접 등록", roster: "참가자 명단", manager: "프로젝트 담당자", inquiry: "문의", booking: "예약" };

const ymd = (d: string) => d.slice(0, 10);

export function buildDirectory(input: { projects: Project[]; bookings: Booking[]; inquiries: MentoringInquiry[]; stored: StoredContact[] }): Contact[] {
  const map = new Map<string, Contact>();
  const touch = (email: string, kind: ContactKind, source: ContactSource, when: string) => {
    const key = teamKey(email);
    let c = map.get(key);
    if (!c) {
      c = { key, id: null, kind, email: email.trim(), org: "", person: "", title: "", phone: "", item: "", tags: [], met: "", traits: "", address: "", expertise: "", extension: "", unsubscribed: false, sources: [], projects: [], inquiries: 0, events: [], firstSeen: when, lastActivity: when };
      map.set(key, c);
    }
    if (!c.sources.includes(source)) c.sources.push(source);
    if (when > c.lastActivity) c.lastActivity = when;
    if (when < c.firstSeen) c.firstSeen = when;
    return c;
  };
  const fill = (c: Contact, values: Partial<Pick<Contact, "org" | "person" | "title" | "phone" | "item">>) => {
    for (const [k, v] of Object.entries(values) as [keyof typeof values, string | undefined][]) if (v && !c[k]) c[k] = v;
  };
  const event = (c: Contact, at: string, text: string) => c.events.push({ at, text, kind: "auto" });
  const active = (b: Booking) => b.status === "requested" || b.status === "confirmed";

  for (const p of input.projects) {
    for (const m of p.managers ?? []) {
      if (!m.email) continue;
      const c = touch(m.email, "org", "manager", p.created_at);
      fill(c, { org: m.org, person: m.name, title: m.title });
      c.projects.push({ id: p.id, name: p.name, role: "manager", booked: 0, done: 0, sessions: p.sessions, status: p.status, from: p.created_at, until: p.completed_at });
      event(c, p.created_at, `${p.name} 담당자로 함께 시작`);
      if (p.completed_at) event(c, p.completed_at, `${p.name} 프로젝트 완료`);
    }
    for (const r of p.roster ?? []) {
      if (!r.email) continue;
      const mine = input.bookings.filter((b) => b.project === p.id && teamKey(b.email) === teamKey(r.email));
      const live = mine.filter(active);
      const c = touch(r.email, "company", "roster", p.created_at);
      fill(c, { org: r.company, person: r.name, item: r.item, phone: r.phone });
      const firstBooking = live.map((b) => b.created_at).sort()[0];
      c.projects.push({
        id: p.id, name: p.name, role: "participant", booked: live.length, done: live.filter((b) => b.session_done).length,
        sessions: p.sessions, status: p.status, from: firstBooking ?? p.created_at, until: p.completed_at,
      });
      event(c, p.created_at, `${p.name} 참가자로 등록`);
      for (const b of mine) {
        if (b.created_at > c.lastActivity) c.lastActivity = b.created_at;
        const label = `${p.name} ${b.session_no ? `${b.session_no}회차 ` : ""}`;
        if (b.status === "cancelled") event(c, b.decided_at ?? b.created_at, `${label}예약 취소 (${b.date})`);
        else if (b.status === "declined") event(c, b.decided_at ?? b.created_at, `${label}신청 조정 요청 (${b.date})`);
        else event(c, b.created_at, `${label}예약 · ${b.date} ${b.hour}시${b.meeting_mode === "in_person" ? " 대면" : b.meeting_mode === "remote" ? " 비대면" : ""}`);
        if (b.session_done) event(c, `${b.date}T${String(b.hour).padStart(2, "0")}:00:00+09:00`, `${label}진행 완료`);
      }
      if (p.completed_at) event(c, p.completed_at, `${p.name} 프로젝트 완료`);
    }
  }
  // 명단에 없는 예약 (일반 멘토링 등)
  for (const b of input.bookings) {
    if (b.project && input.projects.some((p) => p.id === b.project && (p.roster ?? []).some((r) => teamKey(r.email) === teamKey(b.email)))) continue;
    const c = touch(b.email, "company", "booking", b.created_at);
    fill(c, { org: b.org, person: b.name, phone: b.phone });
    event(c, b.created_at, `멘토링 예약 · ${b.date} ${b.hour}시${b.status === "cancelled" ? " (취소)" : b.status === "declined" ? " (조정 요청)" : ""}`);
  }
  for (const q of input.inquiries) {
    const existing = map.get(teamKey(q.email));
    const c = touch(q.email, existing?.kind ?? "company", "inquiry", q.created_at);
    fill(c, { org: q.organization, person: q.name, phone: q.phone });
    c.inquiries += 1;
    const gist = q.message.replace(/\s+/g, " ").slice(0, 60);
    event(c, q.created_at, `${INQUIRY_KIND_LABEL[q.kind]} 접수${q.details?.stage ? ` (${q.details.stage})` : ""}: ${gist}${q.message.length > 60 ? "…" : ""}`);
  }
  // 멘토가 저장한 값이 우선
  for (const s of input.stored) {
    const c = touch(s.email, s.kind, "manual", s.created_at);
    c.id = s.id;
    c.kind = s.kind;
    for (const k of ["org", "person", "title", "phone", "item"] as const) if (s[k]) c[k] = s[k];
    c.tags = s.tags ?? [];
    c.met = s.met ?? "";
    c.traits = s.traits ?? "";
    c.address = s.address ?? "";
    c.expertise = s.expertise ?? "";
    c.extension = s.extension ?? "";
    c.unsubscribed = Boolean(s.unsubscribed_at);
    for (const l of s.logs ?? []) {
      c.events.push({ at: l.at, text: l.text, kind: "log", logId: l.id });
      if (l.at > c.lastActivity) c.lastActivity = l.at;
    }
    // 자동으로 모인 사람이면 '직접 등록' 표시는 빼고 출처만 남긴다
    if (c.sources.length > 1) c.sources = c.sources.filter((x) => x !== "manual");
  }
  for (const c of map.values()) c.events.sort((a, b) => b.at.localeCompare(a.at));
  return [...map.values()].sort((a, b) => b.lastActivity.localeCompare(a.lastActivity));
}

const kstDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" });
/** 2026.12.03 (시각이 있으면 한국 시간 기준 날짜) */
export const shortDate = (iso: string) => (iso.length <= 10 ? iso : kstDate.format(new Date(iso))).slice(0, 10).replace(/-/g, ".");
