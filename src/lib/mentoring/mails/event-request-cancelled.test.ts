import { describe, expect, it } from "vitest";
import { mentors } from "@/content/mentors";
import { mailEventMentorMatched, mailEventRequestCancelled, mailNewInquiry } from "./inquiry";
import { captureMails } from "./send";

const request = {
  mentor: mentors[0].slug,
  kind: "mentoring" as const,
  name: "홍길동",
  organization: "예시 스타트업",
  email: "mentee@example.com",
  phone: "010-1234-5678",
  message: "요청 내용",
  details: { eventName: "비대면 멘토링 데이", ticket: 1 },
};

describe("행사 멘토 요청 취소 · 재신청 안내 메일", () => {
  it("요청한 분에게, 행사 이름 · 잡아 둔 티켓 · 다른 멘토를 고르는 버튼을 담아 보낸다", async () => {
    const [m] = await captureMails(() => mailEventRequestCancelled(request, { eventUrl: "https://onairplanet.com/events/demo?redo=abc#request", reason: "멘토단이 바뀌어 요청하신 멘토와의 멘토링이 어려워졌습니다.", until: "2026-12-24", ticket: 3 }));
    expect(m.to).toBe("mentee@example.com");
    expect(m.subject).toContain("비대면 멘토링 데이 다른 멘토를 선택해 주세요");
    expect(m.html).toContain('href="https://onairplanet.com/events/demo?redo=abc#request"');
    expect(m.html).toContain("다른 멘토 고르기");
    expect(m.html).toContain("신청 #3");
    expect(m.html).toContain("12월 24일까지");
    // 운영자가 적은 삭제 사유가 '취소 사유' 칸에 들어간다
    expect(m.html).toContain(">REASON<");
    expect(m.html).toContain("멘토단이 바뀌어 요청하신 멘토와의 멘토링이 어려워졌습니다.");
  });

  it("최종 취소에는 재선택 링크를 넣지 않는다", async () => {
    const [m] = await captureMails(() => mailEventRequestCancelled(request, { eventUrl: "https://example.com/?redo=x", reason: "본인 요청", final: true }));
    expect(m.html).toContain("티켓 1장이 반환");
    expect(m.html).not.toContain("redo=");
  });

  it("전화번호는 싣지 않고, 사유는 글자 그대로 (태그로 읽히지 않게) 넣는다", async () => {
    const [m] = await captureMails(() => mailEventRequestCancelled(request, { eventUrl: "https://onairplanet.com/events/demo", reason: "중복 <b>신청</b>" }));
    expect(m.html).not.toContain("010-1234-5678");
    expect(m.html).toContain("중복 &lt;b&gt;신청&lt;/b&gt;");
  });
});

describe("관리자 멘토 매칭 안내 메일", () => {
  it("신청자에게 새 멘토 · 이전 멘토 · 신청번호 · 사유를 알리고, 다시 고르는 링크는 넣지 않는다", async () => {
    const [m] = await captureMails(() => mailEventMentorMatched(request, { from: "이전멘토", reason: "일정 <b>변경</b>", ticket: 3, profileUrl: "https://onairplanet.com/mentoring/mentors/demo" }));
    expect(m.to).toBe("mentee@example.com");
    expect(m.subject).toContain(mentors[0].name + " 멘토와 매칭되었습니다");
    expect(m.html).toContain("신청 #3");
    expect(m.html).toContain("이전멘토 멘토");
    expect(m.html).toContain("일정 &lt;b&gt;변경&lt;/b&gt;");
    expect(m.html).toContain("배정된 티켓은 그대로 유지됩니다.");
    expect(m.html).toContain('href="https://onairplanet.com/mentoring/mentors/demo"');
    expect(m.html).not.toContain("redo=");
    expect(m.html).not.toContain("010-1234-5678");
  });

  it("새 멘토 메일에는 관리자가 매칭했다는 안내 · 이전 멘토 · 사유 · 문의 내용이 들어가고, 보통 새 문의에는 들어가지 않는다", async () => {
    const [m, plain] = await captureMails(async () => {
      await mailNewInquiry(request, "https://example.com/inbox", { from: "이전멘토", reason: "일정 <b>변경</b>" });
      await mailNewInquiry(request, "https://example.com/inbox");
    });
    expect(m.subject).toContain("관리자가 매칭한 멘토링 요청");
    expect(m.html).toContain("이전멘토 멘토가 받았던 신청을 관리자가 멘토님께 매칭했습니다");
    expect(m.html).toContain("일정 &lt;b&gt;변경&lt;/b&gt;");
    expect(m.html).toContain("요청 내용");
    expect(m.html).toContain("010-1234-5678");
    expect(plain.subject).toContain("새 멘토링 요청");
    expect(plain.html).not.toContain("매칭");
  });
});
