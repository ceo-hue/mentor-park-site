import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { saveParticipantNote, saveSessionLog } from "@/app/mentoring/admin/participant-actions";
import { setCompanySession } from "@/lib/mentoring/company-access";
import { buildReminder } from "@/lib/mentoring/mails/booking";
import type { Booking } from "@/lib/mentoring/config";
import { GET } from "./route";

const browser = vi.hoisted(() => ({ jar: new Map<string, string>(), mentor: true }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    set: (key: string, value: string) => browser.jar.set(key, value),
    get: (key: string) => browser.jar.has(key) ? { value: browser.jar.get(key) } : undefined,
  }),
  headers: async () => new Headers(),
}));
vi.mock("@/lib/mentoring/auth", async (load) => ({ ...await load<object>(), managementAccess: async () => browser.mentor ? { role: "admin" } : null }));

const mine = "member_a@example.test", other = "member_b@example.test", secret = "멘토만 보는 비공개 메모";
const key = (email: string) => createHash("sha256").update(email).digest("hex");
const person = (email: string) => ({ email, name: "예시", company: "예시 기업" });
const booking = (over: object) => ({
  id: "b1", token: "t1", mentor: "m", date: "2026-12-08", hour: 14, minute: 30, minutes: 30, meeting_mode: "in_person", name: "예시", org: "", email: mine, phone: "", message: "",
  status: "confirmed", mentor_note: "", meeting_place: "회의실", meeting_link: "", project: "one", session_no: 1, session_done: true, created_at: "", decided_at: null, ...over,
});
const project = { id: "one", mentor: "m", name: "예시 멘토링", status: "active", sessions: 2, plan: [{ no: 1, title: "고객 찾기" }, { no: 2, title: "발표 준비" }], roster: [person(mine), person(other)], created_at: "2026-11-01" };
type Row = { project: string; participant_key: string; session_no: number; covered: string; next_step: string; updated_at: string };
let logs: Row[], missing: boolean;
const asked: string[] = [];

beforeEach(() => {
  browser.jar = new Map(); browser.mentor = true; logs = []; missing = false; asked.length = 0;
  vi.stubEnv("SUPABASE_URL", "https://database.example.test");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-only");
  vi.stubEnv("MENTOR_LOGIN_SECRET", "test-only");
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", vi.fn(async (input: string, init?: RequestInit) => {
    const url = new URL(input), table = url.pathname.split("/").at(-1)!, q = url.searchParams;
    asked.push(table);
    if (table === "mentor_projects") return Response.json([project]);
    if (table === "bookings") return Response.json([booking({}), booking({ id: "b2", token: "t2", email: other })]);
    if (table === "mentor_participant_notes") return init?.method === "POST" ? new Response(null, { status: 201 }) : Response.json([{ note: secret }]);
    if (table === "mentor_session_logs") {
      if (missing) return Response.json({ code: "PGRST205" }, { status: 404 });
      const same = (r: Row) => "eq." + r.project === q.get("project") && "eq." + r.participant_key === q.get("participant_key") && (!q.get("session_no") || "eq." + r.session_no === q.get("session_no"));
      if (init?.method === "POST") {
        const row: Row = JSON.parse(String(init.body));
        logs = [...logs.filter(r => !(r.project === row.project && r.participant_key === row.participant_key && r.session_no === row.session_no)), row];
        return new Response(null, { status: 201 });
      }
      if (init?.method === "DELETE") { logs = logs.filter(r => !same(r)); return new Response(null, { status: 204 }); }
      return Response.json(logs.filter(same));
    }
    return Response.json([]);
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

const read = async () => (await (await GET()).json()).mentoring;

describe("MY의 내 멘토링", () => {
  it("로그인하지 않으면 아무것도 조회하지 않는다", async () => {
    expect((await GET()).status).toBe(401);
    expect(asked).toEqual([]);
  });

  it("멘토가 저장한 일지는 그 참가자의 그 회차에만 보인다", async () => {
    expect(await saveSessionLog("one", mine, 1, " 고객 인터뷰 5건 정리 ", "질문지 수정")).toMatchObject({ ok: true, log: { no: 1, covered: "고객 인터뷰 5건 정리" } });
    expect(logs[0].participant_key).toBe(key(mine));
    await setCompanySession(mine);
    const res = await GET();
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    const [p] = (await res.json()).mentoring;
    expect(p.rounds).toMatchObject([
      { name: "1회차", title: "고객 찾기", when: "12월 8일 (화) 14:30 ~ 15:00", state: "완료", log: { covered: "고객 인터뷰 5건 정리", next: "질문지 수정" } },
      { name: "2회차", title: "발표 준비", state: "", log: null },
    ]);
    await setCompanySession(other);
    expect((await read())[0].rounds.every((r: { log: unknown }) => r.log === null)).toBe(true);
  });

  it("멘토 메모는 읽지도 보내지도 않는다", async () => {
    await saveParticipantNote("one", mine, secret);
    asked.length = 0;
    await setCompanySession(mine);
    expect(JSON.stringify(await read())).not.toContain(secret);
    expect(asked).not.toContain("mentor_participant_notes");
    expect(logs).toEqual([]);
  });

  it("일지를 저장해도 멘토 메모는 그대로다", async () => {
    await saveSessionLog("one", mine, 1, "다룬 내용", "");
    expect(asked).not.toContain("mentor_participant_notes");
  });

  it("두 칸을 비우면 지워지고, 다른 회차는 남는다", async () => {
    await saveSessionLog("one", mine, 1, "첫 회차", "");
    await saveSessionLog("one", mine, 2, "둘째 회차", "");
    expect(await saveSessionLog("one", mine, 1, " ", "")).toEqual({ ok: true, log: null });
    expect(logs.map(r => r.session_no)).toEqual([2]);
  });

  it("권한이 없거나 명단에 없거나 너무 길면 저장하지 않는다", async () => {
    expect((await saveSessionLog("one", "stranger@example.test", 1, "내용", "")).error).toBeTruthy();
    expect((await saveSessionLog("one", mine, 1.5, "내용", "")).error).toBeTruthy();
    expect((await saveSessionLog("one", mine, 1, "가".repeat(3001), "")).error).toBeTruthy();
    browser.mentor = false;
    expect((await saveSessionLog("one", mine, 1, "내용", "")).error).toBeTruthy();
    expect(logs).toEqual([]);
  });

  it("저장할 표가 아직 없어도 일정은 그대로 보인다", async () => {
    missing = true;
    await setCompanySession(mine);
    expect((await read())[0].rounds).toHaveLength(2);
    expect((await saveSessionLog("one", mine, 1, "내용", "")).error).toBeTruthy();
  });

  it("전날 알림 메일의 단추는 로그인한 뒤 내 멘토링으로 간다", () => {
    const { html } = buildReminder(booking({}) as Booking, "https://onairplanet.com/mentoring/request/t1");
    expect(html).toContain("https://onairplanet.com/mentoring/login?next=" + encodeURIComponent("/?tab=mentoring"));
    expect(html).toContain("내 멘토링 보기");
  });
});
