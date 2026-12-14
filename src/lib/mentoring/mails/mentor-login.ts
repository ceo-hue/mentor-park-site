import { send } from "./send";
import { brandSubject, button, hint, wrap } from "./layout";
import { lead } from "./compose";

/** 멘토 관리페이지 로그인 링크 (비밀번호 없이 메일로 들어온다) */
export function mentorLoginMail(args: { mentor: string; name: string; url: string; minutes: number }) {
  const body = `${lead(`${args.name} 멘토님, 안녕하세요.`, "아래 버튼을 누르면 멘토 관리페이지로 들어갑니다.\n문의함에서 멘토링 신청자 정보와 요청 내용을 볼 수 있습니다.")}
    ${button(args.url, "관리페이지 열기")}
    ${hint(`이 버튼은 ${args.minutes}분 동안 쓸 수 있습니다. 한 번 들어오면 그 브라우저에서는 7일 동안 다시 로그인하지 않아도 됩니다. 요청하지 않으셨다면 이 메일을 무시하셔도 됩니다. 이 메일은 다른 사람에게 전달하지 마세요.`)}`;
  return {
    subject: brandSubject("멘토 관리페이지 로그인 링크"),
    html: wrap({ mentor: args.mentor }, body, { type: "account", title: "멘토 로그인", preheader: "버튼을 누르면 멘토 관리페이지로 들어갑니다" }),
  };
}

export function mailMentorLogin(args: { to: string; mentor: string; name: string; url: string; minutes: number }) {
  const mail = mentorLoginMail(args);
  return send(args.to, mail.subject, mail.html);
}
