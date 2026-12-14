import { describe, expect, it } from "vitest";
import { readReceivedCard, telDigits, vcardOf, type BusinessCard } from "./card";

const card: BusinessCard = {
  slug: "hong",
  name: "홍길동",
  hanja: "",
  en: "",
  title: "스타트업 멘토",
  org: "온에어플래닛",
  role: "대표",
  phone: "010-1234-5678",
  email: "hong@example.com",
  siteEmail: false,
  web: "https://example.com",
  photo: "/x.jpg",
  summary: "투자, 전략; 성장",
  sns: [],
};

const form = (v: Record<string, string>) => (k: string) => v[k] ?? "";

describe("vcardOf", () => {
  const vcf = vcardOf(card, "https://site.test");
  it("CRLF 줄바꿈, 시작과 끝", () => {
    expect(vcf.startsWith("BEGIN:VCARD\r\nVERSION:3.0\r\n")).toBe(true);
    expect(vcf.endsWith("END:VCARD\r\n")).toBe(true);
  });
  it("이름은 성/이름으로 나누고, 전화는 숫자만", () => {
    expect(vcf).toContain("N:홍;길동;;;");
    expect(vcf).toContain("FN:홍길동");
    expect(vcf).toContain("TEL;TYPE=CELL,VOICE:01012345678");
    expect(vcf).toContain("TITLE:대표 · 스타트업 멘토");
  });
  it("쉼표·쌍반점은 이스케이프", () => {
    expect(vcf.replace(/\r\n /g, "")).toContain("NOTE:투자\\, 전략\\; 성장\\n멘토 프로필: https://site.test/mentoring/mentors/hong");
  });
  it("사이트 문의 메일은 멘토 이메일로 저장하지 않고 메모에 안내한다", () => {
    const v = vcardOf({ ...card, email: "ops@site.test", siteEmail: true }, "https://site.test").replace(/\r\n /g, "");
    expect(v).not.toContain("EMAIL;");
    expect(v).toContain("멘토링 문의(온에어플래닛): ops@site.test");
    expect(vcf).toContain("EMAIL;TYPE=INTERNET,WORK:hong@example.com");
  });
  it("직함에 직책이 이미 들어 있으면 겹쳐 쓰지 않는다", () => {
    const line = vcardOf({ ...card, title: "온에어플래닛 대표" }, "https://site.test").split("\r\n").find((l) => l.startsWith("TITLE:"));
    expect(line).toBe("TITLE:온에어플래닛 대표");
  });
  it("긴 줄은 75바이트 안으로 접는다", () => {
    const long = vcardOf({ ...card, summary: "가".repeat(100) }, "https://site.test");
    expect(long.split("\r\n").every((l) => Buffer.byteLength(l) <= 75)).toBe(true);
  });
  it("빈 값 줄은 넣지 않는다", () => {
    expect(vcardOf({ ...card, org: "", phone: "" }, "https://site.test")).not.toMatch(/ORG:|TEL;/);
  });
});

describe("telDigits", () => {
  it("+와 숫자만 남긴다", () => expect(telDigits("+82 (10) 1234-5678")).toBe("+821012345678"));
});

describe("readReceivedCard", () => {
  it("이름·이메일만 있어도 된다 (이메일은 소문자)", () => {
    expect(readReceivedCard(form({ name: "김철수", email: "Kim@Example.com" }))).toEqual({ name: "김철수", org: "", title: "", phone: "", email: "kim@example.com", memo: "" });
  });
  it("이름이 없으면 오류", () => expect(readReceivedCard(form({ email: "a@b.co" }))).toHaveProperty("error"));
  it("이메일 형식 오류", () => expect(readReceivedCard(form({ name: "가", email: "abc" }))).toHaveProperty("error"));
  it("휴대폰 형식 오류", () => {
    expect(readReceivedCard(form({ name: "가", email: "a@b.co", phone: "전화없음" }))).toHaveProperty("error");
    expect(readReceivedCard(form({ name: "가", email: "a@b.co", phone: "123" }))).toHaveProperty("error");
    expect(readReceivedCard(form({ name: "가", email: "a@b.co", phone: "010-1234-5678" }))).not.toHaveProperty("error");
  });
  it("너무 길면 오류", () => expect(readReceivedCard(form({ name: "가", email: "a@b.co", memo: "x".repeat(501) }))).toHaveProperty("error"));
});
