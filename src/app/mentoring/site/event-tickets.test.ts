import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup as render } from "react-dom/server";
import { events } from "@/content/events";
import { mentors } from "@/content/mentors";
import { eventTickets, mentorInbox } from "@/lib/mentoring/event-tickets";
import { type MentoringInquiry, WAITLIST_NOTE } from "@/lib/mentoring/inquiries";
import { appointments } from "@/lib/mentoring/member-plaza";
import type { Store } from "@/lib/mentoring/stores/shared";
import { EMPTY_SETTINGS } from "@/lib/site/overrides";
import { plaza } from "@/lib/site/onair";
import { requestEventMentoring } from "@/app/events/[slug]/request-actions";
import EventPage from "@/app/events/[slug]/page";
import OrgPage from "../org/page";
import { MentoringInquiries } from "../admin/MentoringInquiries";
import { workspaceItems } from "../me/plaza/workspace";
import { eventsData } from "./data";
import { EventRequests } from "./EventRequests";
import { changeEventTicket } from "./actions";

const slug = "ticket-test";
const [oldMentor, newMentor] = mentors.map(m => m.slug);
const event = { ...events[0], slug, mentors: [oldMentor, newMentor], tickets: { total: 10, until: "2099-12-31" } };
let rows: MentoringInquiry[];
let admin = true;
const mail = vi.fn(async () => true);
const matchMail = vi.fn(async (..._args: unknown[]) => true);
const mentorMail = vi.fn(async (..._args: unknown[]) => true);
const push = vi.fn(async (..._args: unknown[]) => {});
const settings = vi.fn(() => EMPTY_SETTINGS);
const commit = vi.fn(async (_slug: string, before: MentoringInquiry[], after: MentoringInquiry[]) => {
  if (JSON.stringify(rows) !== JSON.stringify(before)) return false;
  rows = structuredClone(after);
  return true;
});
const store = {
  listShowPosts: async () => [], listShowResponses: async () => [],
  listEventRequests: async () => structuredClone(rows),
  commitEventRequests: commit,
  memberActivity: async () => ({ requests: rows, bookings: [], groups: [] }),
} as unknown as Store;
vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ after: vi.fn() }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/site/settings", () => ({ siteSettings: async () => settings() }));
vi.mock("@/lib/mentoring/store", () => ({ getStore: () => store, ifMissing: () => () => [], mentorsReady: async () => {} }));
vi.mock("@/lib/mentoring/auth", () => ({ siteAdminAccess: async () => admin ? { role: "admin" } : null }));
vi.mock("@/lib/mentoring/mail", () => ({ mailEnabled: () => true, mailEventRequestCancelled: () => mail(),
  mailEventMentorMatched: (...args: unknown[]) => matchMail(...args), mailNewInquiry: (...args: unknown[]) => mentorMail(...args) }));
vi.mock("@/lib/mentoring/push", () => ({ pushToMentor: (...args: unknown[]) => push(...args) }));
vi.mock("@/lib/mentoring/inbox-link", () => ({ mentorInboxUrl: async (slug: string) => "https://example.test/inbox/" + slug }));
vi.mock("@/lib/mentoring/org-access", () => ({
  orgSession: async () => "org@example.test", orgProjects: async () => [], orgAccount: async () => null,
  orgPrograms: async () => [{ event, reporter: { name: "기관" } }],
}));
vi.mock("@/lib/site/custom-events", async importOriginal => ({
  ...await importOriginal<typeof import("@/lib/site/custom-events")>(),
  allEvents: () => [event], findEventIn: (id: string) => id === slug ? event : null, publicFeaturedEvents: () => [],
}));
vi.mock("@/lib/support/catalog-server", () => ({ supportCatalog: async () => ({ programs: [] }) }));
vi.mock("@/lib/pmf/showroom-server", () => ({ publicPosts: async () => ({ posts: [] }) }));
vi.mock("../org/actions", () => ({ orgLogout: async () => {} }));
vi.mock("../org/OrgProgramTools", () => ({}));
vi.mock("../org/OrgInfoForm", () => ({ OrgInfoForm: () => null }));
vi.mock("../inquiry-actions", () => ({ saveInquiryNote: vi.fn(), setInquiryStatus: vi.fn() }));

function fixture(n: number): MentoringInquiry {
  return {
    id: randomUUID(), name: "신청자" + n, email: "person" + n + "@example.test", organization: "회사",
    phone: "01012345678", message: "멘토링을 요청합니다.", kind: "mentoring", mentor: oldMentor,
    created_at: new Date(Date.UTC(2026, 10, n)).toISOString(), status: "requested",
    details: { event: slug }, note: n > 10 ? WAITLIST_NOTE : "개인 메모",
  };
}
const release = { kind: "release", version: 0, position: 0, firstWaiting: 11, reason: "신청자 요청", notify: false } as const;
const hold = { ...release, kind: "hold" } as const;
const request = (q: MentoringInquiry, redo?: string, mentor = newMentor) => {
  const form = new FormData();
  for (const key of ["name", "email", "phone", "organization", "message"] as const) form.set(key, q[key]);
  form.set("submission_id", q.id);
  form.set("consent", "on");
  form.set("mentor", mentor);
  if (redo) form.set("redo", redo);
  return requestEventMentoring(slug, {}, form);
};
const page = async (redo?: string) => render(await EventPage({ params: Promise.resolve({ slug }), searchParams: Promise.resolve({ redo }) }));
const my = async (email: string) => workspaceItems({ liked: [], schedule: [], recorded: [] }, await appointments(store, email), store, "test");
function adminScreen() {
  const data = eventsData({ today: "2026-11-01", visits: [], settings: EMPTY_SETTINGS, settingsReady: true,
    projects: [], bookings: [], companies: [], groupSignups: [], passwords: new Map() }, [], [], new Map([[slug, rows]]));
  return render(createElement(EventRequests, { slug, name: "테스트", requests: data.rows[0].requests! }));
}
beforeEach(() => {
  admin = true;
  vi.clearAllMocks();
  settings.mockReturnValue(EMPTY_SETTINGS);
  rows = Array.from({ length: 11 }, (_, i) => fixture(i + 1));
});

describe("행사 신청번호와 티켓", () => {
  it("행사 멘토링은 소속을 필수로 안내하고 동의 없이는 티켓을 발급하지 않는다", async () => {
    rows = [];
    const html = await page();
    expect(html).toContain("/privacy#event");
    expect(html).toContain("소속, 행사, 선택한 멘토");
    expect(html).toContain("멘토링 종료 후 1년까지");
    expect(html).not.toContain('name="optionalConsent"');
    const q = fixture(1);
    const form = new FormData();
    for (const key of ["name", "email", "phone", "organization", "message"] as const) form.set(key, q[key]);
    form.set("submission_id", q.id);
    form.set("mentor", oldMentor);
    expect((await requestEventMentoring(slug, {}, form)).error).toContain("동의");
    expect(rows).toHaveLength(0);
  });

  it("기존 변경 대기 #4를 최종 취소하면 기록이 남고 #11이 배정된다", async () => {
    const q = rows[3];
    q.status = "done";
    q.details!.cancelled = { at: q.created_at, mentor: q.mentor, reason: "멘토단 변경", mailed: null, quiet: true };
    const original = structuredClone(rows);
    expect(adminScreen()).toContain("멘토 변경 대기");
    expect(await page(q.id)).toContain("멘토 변경하기");
    expect((await my(q.email)).calendar[0].href).toContain("redo=" + q.id);
    expect(render(await OrgPage())).toContain("9 / 10");
    expect(rows).toEqual(original);
    expect((await changeEventTicket(slug, q.id, release)).message).toContain("#11 배정");
    expect(rows).toHaveLength(11);
    rows.forEach(({ details, note, status, ...info }, i) => {
      expect(details?.ticket).toBe(i + 1);
      expect(original[i]).toMatchObject(info);
      if (i < 10) expect(note).toBe(original[i].note);
      expect(status).toBe(original[i].status);
    });
    expect(rows[10].note).toBe("");
    expect(rows[3].details?.history?.map(h => h.kind)).toEqual(["hold", "release"]);
    expect(adminScreen()).toContain("티켓 반환 완료");
    expect(render(await OrgPage())).toContain("10 / 10");
    expect((await plaza()).events[0].tickets).toMatchObject({ left: 0, open: false });
    expect((await my(q.email)).calendar).toEqual([]);
    expect((await my(q.email)).history[0].status).toContain("신청 취소");
    expect((await my(rows[10].email)).calendar[0].status).toBe("신청 #11 · 요청 접수");
    expect(await page(q.id)).toContain("기한이 지난 멘토 변경 링크");
    expect((await request(q, q.id)).error).toBeTruthy();
    expect((await changeEventTicket(slug, q.id, release)).error).toBeTruthy();
    expect(mail).not.toHaveBeenCalled();
  });

  it("변경 대기는 좌석을 유지하고 링크를 한 번만 사용하며 이전 멘토의 메모를 보호한다", async () => {
    const q = rows[3];
    expect((await changeEventTicket(slug, q.id, hold)).ok).toBe(true);
    const key = rows[3].details!.redoKey!;
    expect(key).not.toBe(q.id);
    expect(eventTickets(rows, 10)).toMatchObject({ left: 0, held: 1, assigned: 9, waiting: 1 });
    expect(await mentorInbox(store, [rows[3]])).toEqual([]);
    expect((await request(q)).error).toBeTruthy();
    expect((await request(q, key, oldMentor)).error).toBeTruthy();
    expect((await request(rows[1], key)).error).toBeTruthy();
    expect((await request(q, key)).ok).toMatchObject({ ticket: 4, moved: true, waitlist: false });
    expect((await request(q, key)).error).toBeTruthy();
    expect(rows[3].details?.previousNotes?.[0].note).toBe(q.note);
    const inbox = await mentorInbox(store, [rows[3]]);
    expect(inbox[0].mentor).toBe(newMentor);
    expect(JSON.stringify(inbox)).not.toContain("개인 메모");
    const view = render(createElement(MentoringInquiries, { inquiries: inbox }));
    expect(view).toContain("신청 #4");
    expect(view).toContain("멘토 변경 완료");
    expect((await changeEventTicket(slug, q.id, release)).error).toBeTruthy();
  });

  it("관리자가 다른 멘토를 매칭하면 번호와 티켓은 그대로, 신청자와 새 멘토에게 메일을 보낸다", async () => {
    const q = rows[3];
    const match = { ...hold, kind: "match", mentor: newMentor, reason: "기존 멘토 일정 변경", notify: true } as const;
    const res = await changeEventTicket(slug, q.id, match);
    expect(res.message).toContain("멘토 매칭 · 티켓 유지 · 신청자 메일 발송 완료 · 새 멘토 메일 발송 완료");
    expect(rows[3]).toMatchObject({ mentor: newMentor, status: "requested", note: "", details: { ticket: 4, moved: { from: oldMentor }, previousNotes: [{ mentor: oldMentor, note: "개인 메모" }] } });
    expect(rows[3].details?.history).toMatchObject([{ kind: "move", by: "admin", mentor: newMentor, reason: "기존 멘토 일정 변경", mail: "sent" }]);
    expect(matchMail.mock.calls[0][0]).toMatchObject({ email: q.email, mentor: newMentor });
    expect(matchMail.mock.calls[0][1]).toMatchObject({ ticket: 4, waiting: false, reason: "기존 멘토 일정 변경" });
    expect(mentorMail.mock.calls[0]).toMatchObject([{ mentor: newMentor }, "https://example.test/inbox/" + newMentor, { from: mentors[0].name, reason: "기존 멘토 일정 변경" }]);
    expect(push).toHaveBeenCalledTimes(1);
    expect(mail).not.toHaveBeenCalled();
    expect((await mentorInbox(store, [rows[3]]))[0].mentor).toBe(newMentor);
    expect(adminScreen()).toContain("변경 완료");
    // 다시 보내기는 신청자에게만
    expect((await changeEventTicket(slug, q.id, { ...match, kind: "resend", version: 1 })).message).toContain("신청자 메일 발송 완료");
    expect(matchMail).toHaveBeenCalledTimes(2);
    expect(mentorMail).toHaveBeenCalledTimes(1);
    // 같은 화면에서 두 번 누르거나 지금 멘토를 고르면 처리하지 않는다
    expect((await changeEventTicket(slug, q.id, match)).error).toBeTruthy();
    expect((await changeEventTicket(slug, q.id, { ...match, version: 2 })).error).toContain("다른 멘토");
  });

  it("변경 대기 · 티켓 대기도 매칭할 수 있고, 이전 변경 링크는 만료되며, 메일을 끄면 아무에게도 알리지 않는다", async () => {
    const q = rows[3];
    await changeEventTicket(slug, q.id, hold);
    const key = rows[3].details!.redoKey!;
    const match = { ...hold, kind: "match", mentor: newMentor } as const;
    expect((await changeEventTicket(slug, q.id, { ...match, version: 1 })).message).toContain("메일 미발송");
    expect(rows[3].details?.cancelled).toBeUndefined();
    expect((await request(q, key, oldMentor)).error).toContain("만료된");
    expect((await changeEventTicket(slug, rows[10].id, { ...match, position: 1 })).message).toContain("대기 순번 유지");
    expect(eventTickets(rows, 10)).toMatchObject({ assigned: 10, held: 0, waiting: 1 });
    expect([matchMail, mentorMail, push].every(f => !f.mock.calls.length)).toBe(true);
  });

  it("멘토단에 없거나 숨긴 멘토, 취소한 신청, 권한이 없는 요청은 매칭하지 않는다", async () => {
    const match = { ...hold, kind: "match", mentor: newMentor } as const;
    expect((await changeEventTicket(slug, rows[0].id, { ...match, mentor: mentors[2].slug })).error).toContain("멘토단");
    expect((await changeEventTicket(slug, rows[0].id, { ...match, mentor: undefined })).error).toContain("멘토단");
    settings.mockReturnValue({ ...EMPTY_SETTINGS, events: new Map([[slug, { paused_mentors: [newMentor] }]]) });
    expect((await changeEventTicket(slug, rows[0].id, match)).error).toContain("숨긴 멘토");
    settings.mockReturnValue(EMPTY_SETTINGS);
    await changeEventTicket(slug, rows[0].id, release);
    expect((await changeEventTicket(slug, rows[0].id, { ...match, version: 1 })).error).toBeTruthy();
    admin = false;
    expect((await changeEventTicket(slug, rows[1].id, match)).error).toContain("권한");
    expect(rows[1].mentor).toBe(oldMentor);
  });

  it("매칭은 저장하고 실패한 메일만 알려 준다", async () => {
    matchMail.mockResolvedValueOnce(false);
    mentorMail.mockRejectedValueOnce(new Error("offline"));
    const res = await changeEventTicket(slug, rows[0].id, { ...hold, kind: "match", mentor: newMentor, notify: true });
    expect(res.ok).toBe(true);
    expect(res.message).toContain("신청자 메일 발송 실패");
    expect(res.message).toContain("새 멘토 메일 발송 실패");
    expect(rows[0].mentor).toBe(newMentor);
    expect(rows[0].details?.history?.[0].mail).toBe("failed");
  });

  it("반환한 번호를 재사용하지 않고 같은 이메일로 새 신청을 받는다", async () => {
    rows.pop();
    const q = rows[3];
    expect((await changeEventTicket(slug, q.id, release)).error).toContain("대기 순서");
    await changeEventTicket(slug, q.id, { ...release, firstWaiting: null });
    expect((await plaza()).events[0].tickets).toMatchObject({ left: 1, open: true });
    expect(await page()).toContain("남은 티켓 1장");
    const again = { ...q, id: randomUUID() };
    expect((await request(again)).ok).toMatchObject({ ticket: 11, waitlist: false });
    expect((await request(again)).ok).toMatchObject({ ticket: 11, again: true });
    expect(rows).toHaveLength(11);
    expect((await my(q.email)).calendar[0].status).toContain("#11");
  });

  it("동시에 취소해도 한 번만 처리하고 대기 취소는 티켓을 반환하지 않는다", async () => {
    rows.push(fixture(12));
    const q = rows[3];
    const results = await Promise.all([changeEventTicket(slug, q.id, release), changeEventTicket(slug, q.id, release)]);
    expect(results.filter(r => r.ok)).toHaveLength(1);
    expect(eventTickets(rows, 10).waiting).toBe(1);
    expect((await changeEventTicket(slug, rows[11].id, { ...release, position: 1 })).message).toContain("반환할 티켓 없음");
    expect(eventTickets(rows, 10)).toMatchObject({ left: 0, waiting: 0, assigned: 10, released: 2 });
  });

  it("마지막 티켓 동시 신청 시 한 명만 배정하고 다음 신청은 대기로 받는다", async () => {
    rows = rows.slice(0, 9);
    const results = await Promise.all([request(fixture(12)), request(fixture(13))]);
    expect(results.map(r => r.ok?.position).sort()).toEqual([0, 1]);
    expect(eventTickets(rows, 10)).toMatchObject({ waiting: 1, assigned: 10 });
  });

  it("미승인 요청과 저장 충돌에는 성공으로 응답하거나 메일을 보내지 않는다", async () => {
    admin = false;
    expect((await changeEventTicket(slug, rows[0].id, hold)).error).toBeTruthy();
    expect(commit).not.toHaveBeenCalled();
    admin = true;
    for (let i = 0; i < 4; i++) commit.mockResolvedValueOnce(false);
    expect((await changeEventTicket(slug, rows[0].id, { ...release, notify: true })).error).toBeTruthy();
    expect(rows[0].details?.released).toBeUndefined();
    expect(mail).not.toHaveBeenCalled();
  });

  it("안내 실패와 취소 처리를 분리하고 재발송 시 중복 반환하지 않는다", async () => {
    mail.mockRejectedValueOnce(new Error("offline"));
    const q = rows[0];
    expect((await changeEventTicket(slug, q.id, { ...release, notify: true })).message).toContain("메일 발송 실패");
    expect(rows[0].details?.released).toBeTruthy();
    expect((await changeEventTicket(slug, q.id, { ...release, kind: "resend", version: 1 })).message).toContain("발송 완료");
    expect(rows[0].details?.history?.map(h => h.mail)).toEqual(["failed", "sent"]);
    expect(eventTickets(rows, 10).released).toBe(1);
  });
});
