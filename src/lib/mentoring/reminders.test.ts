import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Booking, GroupSignup, Project } from "./config";
import type { MailSettings, QueuedMail } from "./mailQueue";
import { makeReminders } from "./mailWorker";

/**
 * 멘토링 전날 알림 규칙
 * - 앞으로 7일(내일~7일 뒤) 안의 확정된 1:1 예약과 그룹 신청에 만든다
 * - 보낼 시각은 전날 알림 시각(기본 9시)
 * - 그 시각이 이미 지났으면: 그 전에 확정됐고 시작까지 2시간 넘게 남았을 때만 지금 보낸다
 * - 같은 일정에는 한 번만 (dedupe)
 */
const MENTOR = "park-yonggeun";
const KST = (date: string, time: string) => new Date(`${date}T${time}:00+09:00`).toISOString();

function booking(over: Partial<Booking>): Booking {
  return {
    id: "b1", mentor: MENTOR, date: "2026-12-09", hour: 10, status: "confirmed", name: "김멘티", org: "테스트기업", email: "kim@example.com",
    created_at: KST("2026-12-01", "10:00"), decided_at: KST("2026-12-01", "11:00"),
    ...over,
  } as unknown as Booking;
}

function fakeStore(input: { settings?: MailSettings; bookings?: Booking[]; projects?: Project[]; signups?: GroupSignup[] }) {
  const queued: Omit<QueuedMail, "status" | "error" | "tries" | "created_at" | "sent_at">[] = [];
  const store = {
    getMailSettings: async () => input.settings ?? { reminder: true, reminder_hour: 9, sms: true },
    listBookings: async () => input.bookings ?? [],
    listProjects: async () => input.projects ?? [],
    listGroupSignups: async () => input.signups ?? [],
    enqueueMail: async (mail: (typeof queued)[number]) => {
      if (queued.some((q) => q.dedupe === mail.dedupe)) return false;
      queued.push(mail);
      return true;
    },
  };
  return { store: store as unknown as Parameters<typeof makeReminders>[0], queued };
}

const at = (iso: string) => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(iso));
};
beforeEach(() => at(KST("2026-12-07", "10:00")));
afterEach(() => vi.useRealTimers());

describe("1:1 예약 전날 알림", () => {
  it("전날 9시(한국 시간)에 보낸다", async () => {
    const { store, queued } = fakeStore({ bookings: [booking({ date: "2026-12-09", hour: 10 })] });
    expect(await makeReminders(store, MENTOR)).toBe(1);
    expect(queued[0]).toMatchObject({ source: "reminder", to_email: "kim@example.com", send_at: KST("2026-12-08", "09:00"), dedupe: "reminder:b:b1:2026-12-09:10" });
    expect(queued[0].job).toEqual({ t: "reminder-booking", id: "b1", date: "2026-12-09", hour: 10 });
  });

  it("알림 시각을 바꾸면 그 시각에", async () => {
    const { store, queued } = fakeStore({ settings: { reminder: true, reminder_hour: 18, sms: true }, bookings: [booking({})] });
    await makeReminders(store, MENTOR);
    expect(queued[0].send_at).toBe(KST("2026-12-08", "18:00"));
  });

  it("알림을 끄면 만들지 않는다", async () => {
    const { store, queued } = fakeStore({ settings: { reminder: false, reminder_hour: 9, sms: true }, bookings: [booking({})] });
    expect(await makeReminders(store, MENTOR)).toBe(0);
    expect(queued).toHaveLength(0);
  });

  it("확정되지 않았거나 7일 밖이면 만들지 않는다", async () => {
    const { store, queued } = fakeStore({
      bookings: [
        booking({ id: "requested", status: "requested" }),
        booking({ id: "declined", status: "declined" }),
        booking({ id: "today", date: "2026-12-07" }),
        booking({ id: "far", date: "2026-12-15" }),
        booking({ id: "last", date: "2026-12-14" }),
      ],
    });
    await makeReminders(store, MENTOR);
    expect(queued.map((q) => (q.job as { id: string }).id)).toEqual(["last"]);
  });

  it("두 번 돌아도 한 번만 만든다", async () => {
    const { store, queued } = fakeStore({ bookings: [booking({})] });
    expect(await makeReminders(store, MENTOR)).toBe(1);
    expect(await makeReminders(store, MENTOR)).toBe(0);
    expect(queued).toHaveLength(1);
  });

  describe("알림 시각(오늘 9시)이 이미 지난 내일 일정", () => {
    it("그 전에 확정됐으면 지금 보낸다", async () => {
      const { store, queued } = fakeStore({ bookings: [booking({ date: "2026-12-08", hour: 15, decided_at: KST("2026-12-05", "12:00") })] });
      await makeReminders(store, MENTOR);
      expect(queued[0].send_at).toBe(KST("2026-12-07", "10:00"));
    });
    it("알림 시각 뒤에 확정됐으면 보내지 않는다 (방금 확정 메일을 받았다)", async () => {
      const { store, queued } = fakeStore({ bookings: [booking({ date: "2026-12-08", hour: 15, decided_at: KST("2026-12-07", "09:30") })] });
      await makeReminders(store, MENTOR);
      expect(queued).toHaveLength(0);
    });
    it("시작까지 2시간이 안 남았으면 보내지 않는다", async () => {
      at(KST("2026-12-07", "22:30"));
      const { store, queued } = fakeStore({ bookings: [booking({ date: "2026-12-08", hour: 0, decided_at: KST("2026-12-01", "10:00") })] });
      await makeReminders(store, MENTOR);
      expect(queued).toHaveLength(0);
    });
  });
});

describe("그룹 멘토링 전날 알림", () => {
  const project = (over: Partial<Project> = {}) =>
    ({
      id: "p1", mentor: MENTOR, name: "IR 그룹", status: "active", group_mode: "session",
      groups: [{ id: "g1", name: "그룹 A", date: "2026-12-10", start: "14:30" }],
      ...over,
    }) as unknown as Project;
  const signup = (over: Partial<GroupSignup> = {}) =>
    ({ id: "s1", mentor: MENTOR, project: "p1", group_id: "g1", status: "confirmed", name: "이멘티", company: "B사", email: "lee@example.com", created_at: KST("2026-12-01", "10:00"), ...over }) as unknown as GroupSignup;

  it("확정된 신청자에게 전날 9시에", async () => {
    const { store, queued } = fakeStore({ projects: [project()], signups: [signup(), signup({ id: "s2", status: "cancelled", email: "x@example.com" })] });
    expect(await makeReminders(store, MENTOR)).toBe(1);
    expect(queued[0]).toMatchObject({ to_email: "lee@example.com", send_at: KST("2026-12-09", "09:00"), dedupe: "reminder:g:s1:2026-12-10:14:30" });
  });

  it("팀 운영·끝난 프로젝트·다른 그룹은 만들지 않는다", async () => {
    const { store, queued } = fakeStore({
      projects: [project({ id: "team", group_mode: "team" }), project({ id: "done", status: "completed" })],
      signups: [signup({ project: "team" }), signup({ id: "s3", project: "done" }), signup({ id: "s4", group_id: "other" })],
    });
    await makeReminders(store, MENTOR);
    expect(queued).toHaveLength(0);
  });
});
