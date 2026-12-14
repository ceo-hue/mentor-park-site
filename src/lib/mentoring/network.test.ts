import { describe, expect, it } from "vitest";
import { buildNetwork, historyOf, mentorKey, mentorsWhoKnow, peopleOfMentor, personRows, type NetworkSources } from "./network";

const src = (over: Partial<NetworkSources> = {}): NetworkSources => ({
  mentors: [
    { slug: "kim", name: "김멘토", emails: ["kim@mentor.test"] },
    { slug: "lee", name: "이멘토" },
  ],
  events: [{ slug: "demo", name: "데모데이", date: "2026-11-01", mentors: ["kim", "lee"], speakers: [] }],
  projects: [{ id: "p1", mentor: "lee", name: "IR 캠프", created_at: "2026-10-01T00:00:00Z" }],
  inquiries: [{ id: "q1", mentor: "kim", name: "홍길동", organization: "예비창업자", email: "Hong@A.test", created_at: "2026-11-02T01:00:00Z", details: { event: "demo", eventName: "데모데이" } }],
  bookings: [
    { id: "b1", mentor: "lee", name: "홍길동", org: "길동랩", email: "hong@a.test", date: "2026-11-10", status: "confirmed", project: "p1" },
    { id: "b2", mentor: "kim", name: "임꺽정", org: "", email: "lim@b.test", date: "2026-11-11", status: "declined" },
  ],
  groupSignups: [],
  contacts: [{ id: "c1", mentor: "kim", email: "kim@mentor.test", person: "김멘토", org: "", met: "", created_at: "2026-11-01T00:00:00Z" }],
  pmfMembers: [{ email: "park@c.test", name: "박회원", company: "C사", title: "대표" }],
  pmfRequests: [{ id: "r1", from_email: "hong@a.test", to_email: "park@c.test", status: "accepted", created_at: "2026-11-12T00:00:00Z", decided_at: "2026-11-13T00:00:00Z" }],
  links: [{ id: "l1", a: "park@c.test", b: "mentor:lee", via: "hong@a.test", note: "IR 자료 부탁", by: "admin", created_at: "2026-11-14T00:00:00Z" }],
  ...over,
});

describe("buildNetwork", () => {
  const net = buildNetwork(src());
  it("같은 이메일(대소문자 무시)은 한 사람으로 묶고 가장 최근 소속을 쓴다", () => {
    const n = net.nodes.get("hong@a.test");
    expect(n?.name).toBe("홍길동");
    expect(n?.sub).toBe("길동랩");
    expect(net.nodes.has("Hong@A.test")).toBe(false);
  });
  it("확정되지 않은 예약은 만남으로 치지 않는다", () => {
    expect(net.nodes.has("lim@b.test")).toBe(false);
  });
  it("멘토 이메일은 사람이 아니라 멘토로 본다", () => {
    expect(net.nodes.has("kim@mentor.test")).toBe(false);
  });
});

describe("historyOf", () => {
  const net = buildNetwork(src());
  it("참여 프로그램 · 만난 멘토 · 연결된 사람 · 소개", () => {
    const h = historyOf(net, "hong@a.test")!;
    expect(h.programs.map((p) => p.name).sort()).toEqual(["IR 캠프", "데모데이"]);
    expect(h.mentors.map((m) => m.name).sort()).toEqual(["김멘토", "이멘토"]);
    expect(h.people.map((p) => p.name)).toEqual(["박회원"]);
    const park = historyOf(net, "park@c.test")!;
    expect(park.intros[0].text).toBe("홍길동의 소개로 이멘토와 연결");
  });
  it("볼 수 없는 사람이 얽힌 기록은 빠진다", () => {
    const h = historyOf(net, "park@c.test", () => false)!;
    expect(h.people).toEqual([]);
    expect(h.intros).toEqual([]);
  });
});

describe("멘토 보기", () => {
  const net = buildNetwork(src());
  it("멘토가 만난 사람과 그 사람을 아는 멘토", () => {
    expect([...peopleOfMentor(net, "kim")]).toEqual(["hong@a.test"]);
    expect(mentorsWhoKnow(net, "hong@a.test").sort()).toEqual(["김멘토", "이멘토"]);
    expect(personRows(net).find((r) => r.key === "hong@a.test")?.mentors).toBe(2);
    expect(historyOf(net, mentorKey("lee"))?.programs.length).toBe(2);
  });
});
