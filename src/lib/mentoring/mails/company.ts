import { defaultMentor } from "@/content/mentors";
import { send } from "./send";
import { brandSubject, button, hint, wrap } from "./layout";
import { lead } from "./compose";

/** 기업 화면 로그인 링크 (링크를 연 브라우저는 30일 동안 로그인된다) */
export function companyLinkMail(args: { name: string; url: string }) {
  const body = `${lead(`${args.name || "대표"}님, 안녕하세요.`, "아래 버튼을 누르면 기업 화면으로 들어갑니다.\n참여한 프로젝트의 일정, 공유받은 자료, 기업 정보를 한곳에서 볼 수 있습니다.")}
    ${button(args.url, "기업 화면 열기")}
    ${hint("이 버튼은 24시간 동안 쓸 수 있습니다. 한 번 들어오면 그 브라우저에서는 30일 동안 다시 로그인하지 않아도 됩니다. 요청하지 않으셨다면 이 메일을 무시하셔도 됩니다.")}`;
  return {
    subject: brandSubject("기업 화면 로그인 링크"),
    html: wrap({ mentor: defaultMentor.slug }, body, { type: "account", title: "기업 화면 로그인", preheader: "버튼을 누르면 기업 화면으로 들어갑니다" }),
  };
}

export function mailCompanyLink(args: { to: string; name: string; url: string }) {
  const mail = companyLinkMail(args);
  return send(args.to, mail.subject, mail.html);
}
