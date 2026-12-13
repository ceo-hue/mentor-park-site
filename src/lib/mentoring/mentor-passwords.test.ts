import { describe, expect, it } from "vitest";
import { hashMentorPassword, mentorPasswordMatches } from "./mentor-passwords";

describe("멘토 비밀번호 저장", () => {
  it("원래 글자를 남기지 않고, 맞는 비밀번호만 통과시킨다", async () => {
    const hash = await hashMentorPassword("test-pass-123");
    expect(hash).toMatch(/^s1\$[A-Za-z0-9_-]+\$[A-Za-z0-9_-]{43}$/);
    expect(hash).not.toContain("test-pass-123");
    expect(await mentorPasswordMatches("test-pass-123", hash)).toBe(true);
    expect(await mentorPasswordMatches("test-pass-124", hash)).toBe(false);
  });

  it("같은 비밀번호도 매번 다르게 바뀐다 (소금)", async () => {
    expect(await hashMentorPassword("same-password")).not.toBe(await hashMentorPassword("same-password"));
  });

  it("모양이 틀린 저장값은 통과시키지 않는다", async () => {
    expect(await mentorPasswordMatches("x", "plain-text")).toBe(false);
    expect(await mentorPasswordMatches("x", "s1$abc$short")).toBe(false);
  });
});
