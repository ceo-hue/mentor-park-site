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
  it("요청한 분에게, 행사 이름과 다시 요청하는 버튼을 담아 보낸다", async () => {
    const [m] = await captureMails(() => mailEventRequestCancelled(request, { eventUrl: "https://onairplanet.com/events/demo", until: "2026-12-24" }));
    expect(m.to).toBe("mentee@example.com");
    expect(m.subject).toContain("비대면 멘토링 데이 멘토 요청이 취소되었습니다");
    expect(m.html).toContain('href="https://onairplanet.com/events/demo"');
    expect(m.html).toContain("멘토 다시 요청하기");
    expect(m.html).toContain("12월 24일까지");
  });

  it("전화번호는 싣지 않고, 덧붙인 말은 글자 그대로 (태그로 읽히지 않게) 넣는다", async () => {
    const [m] = await captureMails(() => mailEventRequestCancelled(request, { eventUrl: "https://onairplanet.com/events/demo", note: "중복 <b>신청</b>" }));
    expect(m.html).not.toContain("010-1234-5678");
    expect(m.html).toContain("중복 &lt;b&gt;신청&lt;/b&gt;");
  });

  it("덧붙인 말이 없으면 안내 상자를 그리지 않는다", async () => {
    const [m] = await captureMails(() => mailEventRequestCancelled(request, { eventUrl: "https://onairplanet.com/events/demo" }));
    expect(m.html).not.toContain(">NOTICE<");
  });
});
