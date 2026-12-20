import { describe, expect, it } from "vitest";
import { mentors } from "@/content/mentors";
import { mailEventRequestCancelled } from "./inquiry";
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
