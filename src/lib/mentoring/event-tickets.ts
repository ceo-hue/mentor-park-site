import { WAITLIST_NOTE, type MentoringInquiry, type TicketLog } from "./inquiries";
import type { Store } from "./stores/shared";

/** 저장소에서 받은 접수 순서를 기존 신청번호로 사용한다. 반환한 번호도 재사용하지 않는다. */
export function eventTickets(rows: MentoringInquiry[], total: number) {
  let used = 0;
  const list = rows.map((q, i) => ({ q, ticket: q.details?.ticket ?? i + 1 }))
    .sort((a, b) => a.ticket - b.ticket)
    .map(({ q, ticket }) => {
      const released = !!q.details?.released;
      const position = released ? 0 : Math.max(0, ++used - total);
      const held = !released && !!q.details?.cancelled;
      return { q, ticket, position, held, released, waitlist: position > 0, version: q.details?.history?.length ?? 0 };
    });
  return { list, used, left: Math.max(0, total - used), waiting: Math.max(0, used - total),
    held: list.filter(r => r.held).length, released: list.length - used,
    assigned: list.filter(r => !r.released && !r.held && !r.waitlist).length };
}
export type TicketRow = ReturnType<typeof eventTickets>["list"][number];
export function redoKey(row: TicketRow) {
  return row.held ? row.q.details?.redoKey ?? row.q.id : null;
}

export class TicketError extends Error {}
export const STALE_TICKET = "신청 상태가 바뀌었습니다. 새로고침 후 다시 확인해 주세요.";

export function recordTicket(q: MentoringInquiry, log: TicketLog) {
  const d = q.details ??= {};
  (d.history ??= []).push(log);
}

/** 신청을 다른 멘토에게 넘긴다. 신청번호와 순서는 그대로, 이전 멘토의 메모는 새 멘토에게 보이지 않게 따로 둔다. */
export function moveTicket(q: MentoringInquiry, mentor: string, log: Pick<TicketLog, "by" | "reason" | "mail"> & { at: string }) {
  const d = q.details ??= {};
  keepLegacyHold(q);
  if (q.note && q.note !== WAITLIST_NOTE) (d.previousNotes ??= []).push({ mentor: q.mentor, note: q.note });
  q.note = "";
  d.moved = { from: q.mentor, at: log.at };
  delete d.cancelled;
  delete d.redoKey;
  q.mentor = mentor;
  q.status = "requested";
  recordTicket(q, { kind: "move", mentor, ...log });
}

/** 관리자가 직접 매칭한 기록 (신청자가 스스로 고른 변경은 빼고, 지금 멘토의 것만) */
export function matchLog(q: MentoringInquiry) {
  const log = q.details?.history?.findLast(h => h.kind === "move");
  return log && log.by !== "applicant" && log.mentor === q.mentor ? log : null;
}

/** 이전 목록에서 변경 대기로 넘어온 신청도 처리 내역에 사유를 남긴다. */
export function keepLegacyHold(q: MentoringInquiry) {
  const c = q.details?.cancelled;
  if (!c || q.details?.history?.some(h => h.kind === "hold")) return;
  recordTicket(q, { kind: "hold", at: c.at, by: "admin", reason: c.reason, mentor: c.mentor,
    mail: c.mailed ? "sent" : c.quiet ? "skip" : "failed" });
}

type TicketStore = Pick<Store, "listEventRequests" | "commitEventRequests">;

/** 변경할 때만 기존 번호를 고정한다. 동시 요청은 최신 명단에서 조건을 다시 검사한다.
 * 콜백은 재실행되므로 메일·푸시 등은 저장 성공 이후에만 처리한다. */
export async function editTickets<T>(store: TicketStore, slug: string, total: number,
  edit: (state: ReturnType<typeof eventTickets>, rows: MentoringInquiry[], attempt: number) => T) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const before = await store.listEventRequests(slug);
    const rows = structuredClone(before);
    const state = eventTickets(rows, total);
    const waiting = new Set<string>();
    for (const r of state.list) {
      const d = r.q.details!;
      d.ticket = r.ticket;
      if (r.waitlist) waiting.add(r.q.id);
    }
    const result = edit(state, rows, attempt);
    const next = eventTickets(rows, total);
    const promoted: number[] = [];
    for (const r of next.list) {
      const d = r.q.details!;
      d.ticket = r.ticket;
      d.waitlist = r.waitlist;
      if (!r.released && !r.waitlist) {
        if (r.q.note === WAITLIST_NOTE) r.q.note = "";
        if (waiting.has(r.q.id)) {
          recordTicket(r.q, { kind: "promote", by: "system", at: new Date().toISOString(), mentor: r.q.mentor });
          promoted.push(r.ticket);
        }
      }
    }
    if (await store.commitEventRequests(slug, before, rows)) return { result, next, promoted };
  }
  throw new TicketError(STALE_TICKET);
}

/** 정원 변경 및 번호가 저장되지 않은 기존 신청도 행사 화면과 같은 기준으로 읽는다. */
export async function currentTickets(store: Pick<Store, "listEventRequests">, events: string[]) {
  const result = new Map<string, TicketRow>();
  if (!events.length) return result;
  const { siteSettings } = await import("@/lib/site/settings");
  const { findEventIn } = await import("@/lib/site/custom-events");
  const settings = await siteSettings();
  await Promise.all([...new Set(events)].map(async slug => {
    const e = findEventIn(slug, settings);
    if (!e?.tickets) return;
    const rows = await store.listEventRequests(slug);
    for (const r of eventTickets(rows, e.tickets.total).list) result.set(r.q.id, r);
  }));
  return result;
}

export async function mentorInbox(store: Pick<Store, "listEventRequests">, inquiries: MentoringInquiry[]) {
  const tickets = await currentTickets(store, inquiries.flatMap(q => q.details?.event ? [q.details.event] : []));
  return inquiries.flatMap(q => {
    if (!q.details?.event) return [q];
    const row = tickets.get(q.id);
    const current = row?.q ?? q;
    const d = current.details!;
    if (current.mentor !== q.mentor || d.cancelled || d.released) return [];
    return [{ ...current, note: current.note === WAITLIST_NOTE ? "" : current.note, details: { event: d.event, eventName: d.eventName, moved: d.moved,
      ticket: row?.ticket ?? d.ticket, waitlist: row?.waitlist ?? d.waitlist ?? current.note === WAITLIST_NOTE } }];
  });
}
