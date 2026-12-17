import { describe, expect, it } from "vitest";
import { companyWelcomeMail, orgLinkMail, signupRequestMail } from "./member";

describe("member mails", () => {
  it("carries the login link for institutions and new companies", () => {
    expect(orgLinkMail({ name: "양효정", url: "https://onairplanet.com/mentoring/org/login/x" }).html).toContain("/mentoring/org/login/x");
    expect(companyWelcomeMail({ name: "허다빈", url: "https://onairplanet.com/mentoring/company/login/y" }).html).toContain("가입 마치고 들어가기");
  });

  it("shows sign-up requests as text, never as markup", () => {
    const mail = signupRequestMail({ kind: "org", name: "<b>홍길동</b>", email: "a@b.kr", phone: "", org: "관악", title: "팀장", note: "<script>x</script>\n둘째 줄" });
    expect(mail.subject).toContain("기관 담당자 가입 신청");
    expect(mail.html).not.toContain("<script>");
    expect(mail.html).toContain("&lt;b&gt;홍길동&lt;/b&gt;");
    expect(mail.html).toContain("둘째 줄");
  });
});
