import { describe, expect, it } from "vitest";
import { addDays, kstDate, lastSeen, pathCount, summarize, userVisits } from "./traffic";
import { cleanPath, deviceOf, isBot, refHost, type SiteVisit } from "./visits";

const v = (patch: Partial<SiteVisit>): SiteVisit => ({ visitor: "a", who: null, path: "/", referrer: "", device: "PC · Chrome", country: "KR", created_at: "2026-12-12T01:00:00.000Z", ...patch });

describe("방문 주소 정리", () => {
  it("쿼리와 해시를 빼고 비밀 링크 칸을 지운다", () => {
    expect(cleanPath("/mentoring/mentors?sheet=p-1#top")).toBe("/mentoring/mentors");
    expect(cleanPath("/mentoring/request/AbCdEfGhIjKlMnOpQrStUv12")).toBe("/mentoring/request/:token");
    expect(cleanPath("/mentoring/company/login/1790000000.a2ltQGV4YW1wbGUudGVzdA.sigsigsig")).toBe("/mentoring/company/login/:token");
    expect(cleanPath("/events/members-day-2026")).toBe("/events/members-day-2026");
    expect(cleanPath("/mentoring/mentors/park-yonggeun/")).toBe("/mentoring/mentors/park-yonggeun");
  });
  it("다른 사이트 주소·내부 요청은 기록하지 않는다", () => {
    expect(cleanPath("https://evil.example/x")).toBeNull();
    expect(cleanPath("//evil.example/x")).toBeNull();
    expect(cleanPath("/_next/static/x.js")).toBeNull();
    expect(cleanPath("/mentoring/visit")).toBeNull();
    expect(cleanPath(42)).toBeNull();
  });
  it("유입은 다른 사이트 호스트만", () => {
    expect(refHost("https://m.search.naver.com/search?q=x", "onairplanet.com")).toBe("m.search.naver.com");
    expect(refHost("https://www.onairplanet.com/mentoring", "onairplanet.com")).toBe("");
    expect(refHost("javascript:alert(1)", "onairplanet.com")).toBe("");
    expect(refHost("", "onairplanet.com")).toBe("");
  });
  it("기기와 로봇을 가린다", () => {
    expect(deviceOf("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit Version/18.0 Mobile Safari/604.1")).toBe("모바일 · Safari");
    expect(deviceOf("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36")).toBe("PC · Chrome");
    expect(deviceOf("Mozilla/5.0 (Linux; Android 14) KAKAOTALK 10.8")).toBe("모바일 · 카카오톡");
    expect(isBot("Googlebot/2.1")).toBe(true);
    expect(isBot(null)).toBe(true);
    expect(isBot("Mozilla/5.0 (Windows NT 10.0) Chrome/131.0")).toBe(false);
  });
});

describe("트래픽 묶기", () => {
  it("한국 날짜로 센다", () => {
    expect(kstDate("2026-12-11T15:30:00.000Z")).toBe("2026-12-12");
    expect(addDays("2026-12-01", -1)).toBe("2026-11-30");
  });

  it("기간 안의 방문만, 빈 날도 0으로", () => {
    const s = summarize([v({}), v({ created_at: "2026-12-10T01:00:00.000Z" }), v({ created_at: "2026-11-01T01:00:00.000Z" })], "2026-12-12", 7);
    expect(s.from).toBe("2026-12-06");
    expect(s.daily).toHaveLength(7);
    expect(s.total.views).toBe(2);
    expect(s.today).toEqual({ views: 1, visitors: 1 });
    expect(s.daily.find((d) => d.date === "2026-12-11")?.views).toBe(0);
  });

  it("로그인한 브라우저는 로그인 전 방문도 그 사람으로 묶는다", () => {
    const visits = [
      v({ visitor: "b", path: "/", created_at: "2026-12-12T00:00:00.000Z" }),
      v({ visitor: "b", who: "mentor:park-yonggeun", path: "/mentoring/admin", created_at: "2026-12-12T00:05:00.000Z" }),
      v({ visitor: "c", path: "/events/x", referrer: "instagram.com" }),
    ];
    const s = summarize(visits, "2026-12-12", 1);
    expect(s.total.visitors).toBe(2);
    const mentor = s.users.find((u) => u.key === "mentor:park-yonggeun")!;
    expect(mentor.kind).toBe("mentor");
    expect(mentor.views).toBe(2);
    const anon = s.users.find((u) => u.key === "v:c")!;
    expect(anon.kind).toBe("visitor");
    expect(anon.referrer).toBe("instagram.com");
    expect(s.referrers).toEqual([{ host: "instagram.com", views: 1 }]);
    expect(userVisits(visits, "mentor:park-yonggeun").map((x) => x.path)).toEqual(["/mentoring/admin", "/"]);
    expect(lastSeen(visits).get("mentor:park-yonggeun")).toBe("2026-12-12T00:05:00.000Z");
  });

  it("로그아웃한 뒤의 익명 방문은 그 사람으로 세지 않는다", () => {
    const visits = [
      v({ visitor: "b", who: "mentor:park-yonggeun", path: "/mentoring/admin", created_at: "2026-12-12T00:05:00.000Z" }),
      v({ visitor: "b", path: "/mentoring/mentors", created_at: "2026-12-12T00:30:00.000Z" }),
    ];
    const s = summarize(visits, "2026-12-12", 1);
    expect(s.users.find((u) => u.key === "mentor:park-yonggeun")!.views).toBe(1);
    expect(s.users.find((u) => u.key === "v:b")!.views).toBe(1);
    expect(lastSeen(visits).get("mentor:park-yonggeun")).toBe("2026-12-12T00:05:00.000Z");
  });

  it("구분별 사람 수는 목록을 줄이기 전에 세고, 로그인한 사람과 고른 사람은 목록에 남긴다", () => {
    const visits = [
      v({ visitor: "m", who: "mentor:park-yonggeun", created_at: "2026-12-10T00:00:00.000Z" }),
      v({ visitor: "old", created_at: "2026-12-09T00:00:00.000Z" }),
      ...Array.from({ length: 5 }, (_, i) => v({ visitor: `n${i}`, created_at: `2026-12-12T0${i}:00:00.000Z` })),
    ];
    const s = summarize(visits, "2026-12-12", 7, { pages: 5, referrers: 5, users: 2, keep: "v:old" });
    expect(s.kinds).toEqual({ mentor: 1, admin: 0, company: 0, visitor: 6 });
    expect(s.users.map((u) => u.key).sort()).toEqual(["mentor:park-yonggeun", "v:n3", "v:n4", "v:old"].sort());
  });

  it("페이지와 그 아래 주소를 함께 센다", () => {
    const visits = [v({ path: "/events/a" }), v({ visitor: "z", path: "/events/a/award" }), v({ path: "/events/ab" })];
    expect(pathCount(visits, "/events/a")).toEqual({ views: 2, visitors: 2 });
  });
});
