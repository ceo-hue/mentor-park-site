import { describe, expect, it } from "vitest";
import { notices, optionalIssue, type NoticeKind } from "./legal";
import { readContact } from "./mentoring/inquiry-form";

describe("개인정보 동의 범위", () => {
  for (const kind of Object.keys(notices) as NoticeKind[]) {
    const notice = notices[kind];
    it(notice.title + " 양식과 처리방침의 항목을 확인한다", () => {
      expect(notice.purpose && notice.fields && notice.period).toBeTruthy();
      expect(Boolean(notice.optional)).toBe(Boolean(notice.keys?.length));
      expect(Boolean(notice.optional)).toBe(Boolean(notice.optionalPurpose));
      const form = new FormData();
      form.set("consent", "on");
      expect(optionalIssue(form, kind)).toBeUndefined();
      for (const key of notice.keys ?? []) {
        form.set(key, "  ");
        expect(optionalIssue(form, kind)).toBeUndefined();
        form.set(key, "자료");
        expect(optionalIssue(form, kind)?.error).toContain("선택");
        form.set("optionalConsent", "on");
        expect(optionalIssue(form, kind)).toBeUndefined();
        form.delete("optionalConsent");
        form.delete(key);
      }
    });
  }
  it("문의와 멘토링에서 선택 동의로 필수 동의를 대신할 수 없다", () => {
    const form = new FormData();
    form.set("submission_id", "e02112af-a51f-484f-b674-ac78c63d565c");
    form.set("name", "테스트");
    form.set("email", "test@example.com");
    form.set("phone", "01000000000");
    form.set("message", "프로젝트 상담");
    form.set("optionalConsent", "on");
    expect(readContact(form)).toMatchObject({error: expect.stringContaining("동의")});
    form.delete("optionalConsent");
    form.set("consent", "on");
    expect(readContact(form)).toMatchObject({organization: ""});
  });
});
