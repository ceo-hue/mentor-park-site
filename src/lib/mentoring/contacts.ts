import { hasOneOnOne, teamKey, type Booking, type GroupSignup, type Project } from "./config";
import { DEAL_STAGE_LABEL, type Deal, type DealStage } from "./deals";
import { INQUIRY_KIND_LABEL, type MentoringInquiry } from "./inquiries";

/**
 * 고객 관리: 기관(운영사) 담당자와 멘토링 받은 기업.
 * 프로젝트 참가자 명단·담당자·문의함·예약에서 자동으로 모으고, 같은 사람은 이메일로 합친다.
 * 멘토가 남긴 '만난 곳·주요 특징·기록'과 자동으로 생기는 기록(참여·예약·진행·문의)을 함께 보여 준다.
 */
/** 기관(운영사) · 기업 · 예비창업(아직 회사가 없을 수 있다) */
export type ContactKind = "org" | "company" | "pre";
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
  /** 관계 메모 (예: 멘티, 선배기업, 투자사, 협력사). 구분(기관·기업)과 달리 자유롭게 적는다 */
  relation?: string;
  /** 명함 정보: 주소 · 전문분야·전문성 · 내선번호 */
  address: string;
  expertise: string;
  extension: string;
  /** 안내·홍보 메일 수신거부 시각 (null이면 받음) */
  unsubscribed_at: string | null;
  /** 다음에 연락할 날짜 YYYY-MM-DD (없으면 null)와 할 일 */
  next_at: string | null;
  next_text: string;
  logs: ContactLog[];
  /** 이메일을 바꾸기 전 주소들: 명단·예약·문의에 남은 예전 주소의 기록도 이 고객으로 모은다 */
  old_emails?: string[];
  created_at: string;
  updated_at: string;
};

/** 이 이메일이 저장된 고객의 지금 주소이거나 예전 주소인지 */
export const sameContact = (s: Pick<StoredContact, "email" | "old_emails">, email: string) =>
  teamKey(s.email) === teamKey(email) || (s.old_emails ?? []).some((e) => teamKey(e) === teamKey(email));

export type ContactSource = "manual" | "roster" | "manager" | "inquiry" | "booking" | "group" | "deal";
export type ContactProject = {
  id: string;
  name: string;
  role: "participant" | "manager";
  booked: number;
  done: number;
  sessions: number;
  status: Project["status"];
  /** 함께한 기간: 시작(멘토링 등록일 또는 첫 예약) ~ 끝(완료일, 진행 중이면 null) */
  from: string;
  until: string | null;
  /** 1:1 회차 예약을 받는 멘토링인지 (false면 그룹 멘토링만) */
  oneOnOne: boolean;
  /** 신청한 그룹 이름 (그룹 멘토링) */
  groups: string[];
};
/** 고객 카드에 붙는 영업 요약 */
export type ContactDeal = { id: string; title: string; stage: DealStage; amount: number | null };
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
  relation: string;
  address: string;
  expertise: string;
  extension: string;
  unsubscribed: boolean;
  /** 바꾸기 전 이메일 (직접 저장한 고객만) */
  oldEmails: string[];
  /** 다음 연락 (직접 저장한 고객만) */
  nextAt: string | null;
  nextText: string;
  deals: ContactDeal[];
  sources: ContactSource[];
  projects: ContactProject[];
  inquiries: number;
  events: ContactEvent[];
  firstSeen: string;
  lastActivity: string;
};

export const CONTACT_KIND_LABEL: Record<ContactKind, string> = { org: "기관(운영사)", company: "기업", pre: "예비창업" };
/** 카드처럼 좁은 곳에 쓰는 짧은 구분 */
export const CONTACT_KIND_SHORT: Record<ContactKind, string> = { org: "기관", company: "기업", pre: "예비창업" };
/** 보여 줄 기관·회사명: 회사가 없는 예비창업자는 '예비창업'으로 */
export const contactOrg = (c: Pick<Contact, "org" | "kind">) => c.org || (c.kind === "pre" ? "예비창업" : "");
export const CONTACT_SOURCE_LABEL: Record<ContactSource, string> = { manual: "직접 등록", roster: "참가자 명단", manager: "프로젝트 담당자", inquiry: "문의", booking: "예약", group: "그룹 신청", deal: "영업" };

export function buildDirectory(input: { projects: Project[]; bookings: Booking[]; inquiries: MentoringInquiry[]; stored: StoredContact[]; groupSignups?: GroupSignup[]; deals?: Deal[] }): Contact[] {
  const map = new Map<string, Contact>();
  // 이메일을 바꾼 고객: 예전 주소로 모인 명단·예약·문의도 지금 주소의 고객으로 합친다
  const moved = new Map<string, string>();
  for (const s of input.stored) for (const old of s.old_emails ?? []) if (teamKey(old) !== teamKey(s.email)) moved.set(teamKey(old), s.email.trim());
  const touch = (raw: string, kind: ContactKind, source: ContactSource, when: string) => {
    const email = moved.get(teamKey(raw)) ?? raw.trim();
    const key = teamKey(email);
    let c = map.get(key);
    if (!c) {
      c = { key, id: null, kind, email, org: "", person: "", title: "", phone: "", item: "", tags: [], met: "", traits: "", relation: "", address: "", expertise: "", extension: "", unsubscribed: false, oldEmails: [], nextAt: null, nextText: "", deals: [], sources: [], projects: [], inquiries: 0, events: [], firstSeen: when, lastActivity: when };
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
      c.projects.push({ id: p.id, name: p.name, role: "manager", booked: 0, done: 0, sessions: p.sessions, status: p.status, from: p.created_at, until: p.completed_at, oneOnOne: hasOneOnOne(p), groups: [] });
      event(c, p.created_at, `${p.name} 담당자로 함께 시작`);
      if (p.completed_at) event(c, p.completed_at, `${p.name} 멘토링 완료`);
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
        sessions: p.sessions, status: p.status, from: firstBooking ?? p.created_at, until: p.completed_at, oneOnOne: hasOneOnOne(p), groups: [],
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
      if (p.completed_at) event(c, p.completed_at, `${p.name} 멘토링 완료`);
    }
  }
  // 명단에 없는 예약 (일반 멘토링 등)
  for (const b of input.bookings) {
    if (b.project && input.projects.some((p) => p.id === b.project && (p.roster ?? []).some((r) => teamKey(r.email) === teamKey(b.email)))) continue;
    const c = touch(b.email, "company", "booking", b.created_at);
    fill(c, { org: b.org, person: b.name, phone: b.phone });
    event(c, b.created_at, `멘토링 예약 · ${b.date} ${b.hour}시${b.status === "cancelled" ? " (취소)" : b.status === "declined" ? " (조정 요청)" : ""}`);
  }
  // 그룹 멘토링 신청: 명단에 있는 사람은 그 멘토링 칸에 그룹을 붙이고, 없으면 참가자로 새로 넣는다
  for (const g of input.groupSignups ?? []) {
    const p = input.projects.find((x) => x.id === g.project);
    if (!p) continue;
    const groupName = p.groups?.find((x) => x.id === g.group_id)?.name ?? "그룹";
    const c = touch(g.email, "company", "group", g.created_at);
    fill(c, { org: g.company, person: g.name, item: g.item, phone: g.phone });
    let entry = c.projects.find((x) => x.id === p.id && x.role === "participant");
    if (!entry) {
      entry = { id: p.id, name: p.name, role: "participant", booked: 0, done: 0, sessions: p.sessions, status: p.status, from: g.created_at, until: p.completed_at, oneOnOne: hasOneOnOne(p), groups: [] };
      c.projects.push(entry);
    }
    if (g.status === "confirmed" && !entry.groups.includes(groupName)) entry.groups.push(groupName);
    event(c, g.created_at, `${p.name} 그룹 멘토링 신청 · ${groupName}`);
    if (g.status === "cancelled") event(c, g.cancelled_at ?? g.created_at, `${p.name} ${groupName} 신청 취소`);
  }
  for (const q of input.inquiries) {
    if (q.details?.cancelled || q.details?.released) continue;
    const existing = map.get(teamKey(moved.get(teamKey(q.email)) ?? q.email));
    const c = touch(q.email, existing?.kind ?? "company", "inquiry", q.created_at);
    fill(c, { org: q.organization, person: q.name, phone: q.phone });
    c.inquiries += 1;
    const gist = q.message.replace(/\s+/g, " ").slice(0, 60);
    event(c, q.created_at, `${INQUIRY_KIND_LABEL[q.kind]} 접수${q.details?.stage ? ` (${q.details.stage})` : ""}: ${gist}${q.message.length > 60 ? "…" : ""}`);
  }
  // 기관 영업 카드: 담당자에게 영업 요약과 단계 기록을 붙인다
  for (const d of input.deals ?? []) {
    if (!d.contact) continue;
    const existing = map.get(teamKey(moved.get(teamKey(d.contact)) ?? d.contact));
    const c = touch(d.contact, existing?.kind ?? "org", "deal", d.created_at);
    fill(c, { org: d.org });
    c.deals.push({ id: d.id, title: d.title, stage: d.stage, amount: d.amount });
    event(c, d.created_at, `영업 시작: ${d.title}`);
    // 첫 기록은 만든 때의 단계라 '영업 시작'으로 대신한다
    for (const h of (d.history ?? []).slice(1)) event(c, h.at, `영업 ${d.title} · ${DEAL_STAGE_LABEL[h.stage]} 단계로`);
  }
  // 멘토가 저장한 값이 우선
  for (const s of input.stored) {
    const c = touch(s.email, s.kind, "manual", s.created_at);
    c.id = s.id;
    c.kind = s.kind;
    for (const k of ["org", "person", "title", "phone", "item"] as const) if (s[k]) c[k] = s[k];
    // 회사명 없는 예비창업자로 저장했으면 예약·명단에서 모인 회사명을 쓰지 않는다
    if (s.kind === "pre" && !s.org) c.org = "";
    c.tags = s.tags ?? [];
    c.met = s.met ?? "";
    c.traits = s.traits ?? "";
    c.relation = s.relation ?? "";
    c.address = s.address ?? "";
    c.expertise = s.expertise ?? "";
    c.extension = s.extension ?? "";
    c.unsubscribed = Boolean(s.unsubscribed_at);
    c.oldEmails = (s.old_emails ?? []).filter((e) => teamKey(e) !== teamKey(s.email));
    c.nextAt = s.next_at ?? null;
    c.nextText = s.next_text ?? "";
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

/**
 * 자료 요청처럼 '이날 다시 확인'이 생길 때 다음 연락을 잡는다.
 * 이미 더 이른 다음 연락이 잡혀 있으면 그대로 둔다 (빈 객체).
 */
export function followUpPatch(
  existing: { next_at?: string | null } | undefined,
  next: { at: string; text: string } | null | undefined
): { next_at?: string; next_text?: string } {
  if (!next) return {};
  if (existing?.next_at && existing.next_at <= next.at) return {};
  return { next_at: next.at, next_text: next.text };
}

/** 다음 연락일이 오늘이거나 지난 고객 (일정 탭 '처리할 일') */
export type FollowUp = { email: string; name: string; org: string; kind: ContactKind; at: string; text: string };
export function dueFollowUps(stored: StoredContact[], today: string): FollowUp[] {
  return stored
    .filter((s) => s.next_at && s.next_at <= today)
    .map((s) => ({ email: s.email, name: s.person, org: s.org, kind: s.kind, at: s.next_at!, text: s.next_text ?? "" }))
    .sort((a, b) => a.at.localeCompare(b.at));
}
