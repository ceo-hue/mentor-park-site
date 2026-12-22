import { beforeEach, describe, expect, it, vi } from "vitest";

const memberSession = vi.fn();
const companyProfile = vi.fn();
const findMentor = vi.fn();
vi.mock("./member", () => ({ memberSession }));
vi.mock("./company-access", () => ({ companyProfile }));
vi.mock("./store", () => ({ getStore: () => ({}) }));
vi.mock("@/content/mentors", () => ({ findMentor }));
const { requesterContact } = await import("./requester-contact");

const as = (role: string, name: string, identity: string, email: string | null) => memberSession.mockResolvedValue({ member: { role, name, home: "" }, identity, email });

describe("의뢰서에 미리 채우는 연락처", () => {
  beforeEach(() => vi.resetAllMocks());

  it("로그인하지 않으면 아무것도 채우지 않는다", async () => {
    memberSession.mockResolvedValue(null);
    expect(await requesterContact()).toBeNull();
  });
  it("기업은 회사 이름이 아니라 담당자 이름을 쓰고, 소속은 돌려주지 않는다", async () => {
    as("company", "예시 회사", "company:a@example.com", "a@example.com");
    companyProfile.mockResolvedValue({ person: "홍길동", company: "예시 회사", phone: "02-000-0000" });
    expect(await requesterContact()).toEqual({ name: "홍길동", email: "a@example.com", phone: "02-000-0000" });
  });
  it("기관은 저장된 전화번호가 없어 비워 둔다", async () => {
    as("org", "김담당", "org:b@example.com", "b@example.com");
    expect(await requesterContact()).toEqual({ name: "김담당", email: "b@example.com", phone: "" });
  });
  it("멘토 프로필이 없는 관리자는 이름을 비워 둔다", async () => {
    as("admin", "관리자", "admin", null);
    expect(await requesterContact()).toEqual({ name: "", email: "", phone: "" });
  });
  it("정보를 읽지 못해도 의뢰서는 열린다", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    as("company", "", "company:a@example.com", "a@example.com");
    companyProfile.mockRejectedValue(new Error("db"));
    expect(await requesterContact()).toBeNull();
  });
});
