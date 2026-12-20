import { defaultMentor } from "@/content/mentors";
import { brand } from "@/content/site";
import { send } from "./send";
import { brandSubject, button, esc, hint, infoCard, sectionLabel, wrap } from "./layout";
import { lead } from "./compose";

/** 기관 워크스페이스 로그인 링크 */
export function orgLinkMail(args: { name: string; url: string }) {
  const body = `${lead(`${args.name || "담당자"}님, 안녕하세요.`, "아래 버튼을 누르면 기관 워크스페이스로 들어갑니다.\n맡으신 멘토링의 진행 현황과 보고서, 서류를 한곳에서 볼 수 있습니다.")}
    ${button(args.url, "기관 워크스페이스 열기")}
    ${hint("이 버튼은 24시간 동안 쓸 수 있습니다. 한 번 들어오면 그 브라우저에서는 30일 동안 다시 로그인하지 않아도 됩니다. 요청하지 않으셨다면 이 메일을 무시하셔도 됩니다.")}`;
  return {
    subject: brandSubject("기관 워크스페이스 로그인 링크"),
    html: wrap({ mentor: defaultMentor.slug }, body, { type: "account", title: "기관 로그인", preheader: "버튼을 누르면 기관 워크스페이스로 들어갑니다" }),
  };
}
export function mailOrgLink(args: { to: string; name: string; url: string }) {
  const mail = orgLinkMail(args);
  return send(args.to, mail.subject, mail.html);
}

/** 기업 회원가입: 이메일 확인 겸 첫 로그인 링크 */
export function companyWelcomeMail(args: { name: string; url: string }) {
  const body = `${lead(`${args.name || "대표"}님, 온에어플래닛에 오신 것을 환영합니다.`, "아래 버튼을 누르면 가입이 끝나고 기업 워크스페이스로 들어갑니다.\n정부지원사업 찾기, 투자자 찾기, 멘토 찾기와 내 멘토링을 한곳에서 이용할 수 있습니다.")}
    ${button(args.url, "가입 마치고 들어가기")}
    ${hint("이 버튼은 24시간 동안 쓸 수 있습니다. 다음부터는 로그인 화면에서 이메일만 적으면 로그인 링크를 받을 수 있습니다. 가입하지 않으셨다면 이 메일을 무시하셔도 됩니다.")}`;
  return {
    subject: brandSubject("회원가입을 마쳐 주세요"),
    html: wrap({ mentor: defaultMentor.slug }, body, { type: "account", title: "기업 회원가입", preheader: "버튼을 누르면 가입이 끝납니다" }),
  };
}
export function mailCompanyWelcome(args: { to: string; name: string; url: string }) {
  const mail = companyWelcomeMail(args);
  return send(args.to, mail.subject, mail.html);
}

/** 프로그램 보고 초대: 운영자가 기관 담당자를 프로그램 현황 보기에 초대한다 */
export function programInviteMail(args: { name: string; program: string; url: string }) {
  const body = `${lead(`${args.name || "담당자"}님, 안녕하세요.`, `온에어플래닛에서 ‘${args.program}’ 프로그램의 진행 현황을 볼 수 있도록 초대해 드렸습니다.\n아래 버튼을 누르면 기관 워크스페이스에서 신청 · 멘토링 · 보고서를 한곳에서 볼 수 있습니다.`)}
    ${button(args.url, "프로그램 현황 보기")}
    ${hint("이 버튼은 24시간 동안 쓸 수 있습니다. 다음부터는 로그인 화면에서 이 이메일을 적으면 로그인 링크를 받을 수 있습니다.")}`;
  return {
    subject: brandSubject(`${args.program} 프로그램 현황 보기 초대`),
    html: wrap({ mentor: defaultMentor.slug }, body, { type: "account", title: "프로그램 보고 초대", preheader: `${args.program} 진행 현황을 볼 수 있습니다` }),
  };
}
export function mailProgramInvite(args: { to: string; name: string; program: string; url: string }) {
  const mail = programInviteMail(args);
  return send(args.to, mail.subject, mail.html);
}

/** 프로그램 알림 (멘토 초대 · 검토 결과 · 운영자 알림 등): 인사 + 문단 + 버튼 하나 */
export function programNoticeMail(args: { name: string; subject: string; title: string; text: string; url: string; button: string; internal?: boolean }) {
  const body = `${lead(`${args.name || "담당자"}님, 안녕하세요.`, args.text)}
    ${button(args.url, args.button)}`;
  return {
    subject: brandSubject(args.subject),
    html: wrap({ mentor: defaultMentor.slug }, body, { type: args.internal ? "internal" : "account", title: args.title, preheader: args.subject }),
  };
}
export function mailProgramNotice(args: { to: string; name: string; subject: string; title: string; text: string; url: string; button: string }) {
  const mail = programNoticeMail(args);
  return send(args.to, mail.subject, mail.html);
}
/** 운영자에게 프로그램 알림 (검토 요청 · 신뢰 기관 게시) */
export function mailOperatorProgramNotice(args: { subject: string; title: string; text: string; url: string; button: string }) {
  const mail = programNoticeMail({ ...args, name: "원장", internal: true });
  return send(process.env.SIGNUP_NOTIFY_EMAIL || brand.email, mail.subject, mail.html);
}

export type SignupRequest = { kind: "mentor" | "org"; name: string; email: string; phone: string; org: string; title: string; note: string };

/** 멘토·기관 가입 신청: 운영자(원장님)에게 알린다. 승인은 기존 관리 화면에서 등록하는 것으로 한다 */
export function signupRequestMail(r: SignupRequest) {
  const what = r.kind === "mentor" ? "멘토" : "기관 담당자";
  const how = r.kind === "mentor"
    ? "승인하시려면 사이트 관리에서 멘토를 등록하고 로그인 이메일을 넣어 주세요. 등록하면 이분이 로그인 화면에서 이메일로 들어올 수 있습니다."
    : "승인하시려면 사이트 관리 → 기관 탭에서 프로그램을 골라 '승인하고 초대'를 눌러 주세요. 그러면 이분이 그 프로그램 현황을 볼 수 있습니다.";
  const body = `${lead("원장님, 새 가입 신청이 들어왔습니다.", `${what} 가입을 신청했습니다. 내용을 확인하고 승인해 주세요.`)}
    ${sectionLabel("가입 신청")}${infoCard([
      ["이름", `${esc(r.name)}${r.title ? ` · ${esc(r.title)}` : ""}`],
      ["소속", esc(r.org)],
      ["휴대폰", esc(r.phone)],
      ["이메일", esc(r.email)],
      ["안내", esc(r.note).replace(/\n/g, "<br/>")],
    ])}
    ${hint(how)}`;
  return {
    subject: brandSubject(`${what} 가입 신청 · ${r.name}`),
    html: wrap({ mentor: defaultMentor.slug }, body, { type: "internal", title: `${what} 가입 신청`, preheader: `${r.name} · ${r.org}` }),
  };
}
export function mailSignupRequest(r: SignupRequest) {
  const mail = signupRequestMail(r);
  return send(process.env.SIGNUP_NOTIFY_EMAIL || brand.email, mail.subject, mail.html, [], r.email);
}
