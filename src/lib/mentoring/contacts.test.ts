import { describe, expect, it } from "vitest";
import { buildDirectory, followUpPatch, sameContact, type StoredContact } from "./contacts";
import type { MentoringInquiry } from "./inquiries";

const stored = (patch: Partial<StoredContact>): StoredContact => ({
  id: "c1", mentor: "m", kind: "company", email: "new@example.test", org: "", person: "", title: "", phone: "", item: "", tags: [], met: "", traits: "",
  address: "", expertise: "", extension: "", unsubscribed_at: null, next_at: null, next_text: "", logs: [], created_at: "2026-12-01", updated_at: "2026-12-01", ...patch,
});
const inquiry = (email: string) => ({ id: "q1", mentor: "m", kind: "mentoring", name: "홍길동", organization: "예시랩", email, phone: "", message: "문의", details: {}, status: "requested", note: "", created_at: "2026-11-01" }) as unknown as MentoringInquiry;

describe("고객 이메일 바꾸기", () => {
  it("예전 주소로 모인 기록을 새 주소의 고객으로 합친다", () => {
    const list = buildDirectory({ projects: [], bookings: [], inquiries: [inquiry("Old@Example.test")], stored: [stored({ old_emails: ["old@example.test"], met: "데모데이" })] });
    expect(list).toHaveLength(1);
    expect(list[0].email).toBe("new@example.test");
    expect(list[0].inquiries).toBe(1);
    expect(list[0].met).toBe("데모데이");
    expect(list[0].oldEmails).toEqual(["old@example.test"]);
  });

  it("지금 주소와 예전 주소 모두 같은 고객으로 본다", () => {
    const s = stored({ old_emails: ["old@example.test"] });
    expect(sameContact(s, " NEW@example.test")).toBe(true);
    expect(sameContact(s, "old@example.test")).toBe(true);
    expect(sameContact(s, "other@example.test")).toBe(false);
  });
});

describe("다음 연락 잡기", () => {
  it("더 이른 다음 연락이 있으면 그대로 둔다", () => {
    expect(followUpPatch({ next_at: "2026-12-10" }, { at: "2026-12-14", text: "자료" })).toEqual({});
    expect(followUpPatch({ next_at: "2026-12-20" }, { at: "2026-12-14", text: "자료" })).toEqual({ next_at: "2026-12-14", next_text: "자료" });
    expect(followUpPatch(undefined, null)).toEqual({});
  });
});
