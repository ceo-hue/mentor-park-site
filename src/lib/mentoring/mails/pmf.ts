import { defaultMentor } from "@/content/mentors";
import { send } from "./send";
import { brandSubject, button, chip, esc, hint, infoCard, link, noteBox, wrap } from "./layout";
import { lead } from "./compose";

/** PMF 인터뷰 네트워크 메일 (네트워크형: 멘토 카드 없이 PMF 머리 띠) */

type PmfPerson = { name: string; company: string; title: string; kind: "mentor" | "mentee"; item: string; target: string };
const pmfWho = (p: PmfPerson) => `${p.name}${p.title ? ` ${p.title}` : ""}${p.company ? ` · ${p.company}` : ""}`;
function pmfCard(p: PmfPerson, extra: [string, string][] = []) {
  return infoCard([["아이템", esc(p.item)], ["타깃 고객", esc(p.target)], ...extra], {
    top: `${chip(p.kind === "mentor" ? "멘토" : "멘티", "ink")} ${esc(pmfWho(p))}`,
    gap: 16,
  });
}
const pmfWrap = (body: string, title: string, sub?: string) => wrap({ mentor: defaultMentor.slug }, body, { type: "network", title, sub });
const hello = (name: string) => `${name || "대표"}님, 안녕하세요.`;

/** 로그인 링크 (링크가 곧 열쇠라 30일 동안만 쓴다) */
export function mailPmfLink(args: { to: string; name: string; url: string }) {
  const body = `${lead(hello(args.name), "PMF 인터뷰 네트워크에 들어가는 개인 링크입니다. 참여에 동의한 멘토·멘티의 경력과 아이템을 보고, 서로 시장성을 확인하는 인터뷰를 요청할 수 있습니다.")}
    ${button(args.url, "PMF 네트워크 열기")}
    ${hint("이 링크는 30일 동안 쓸 수 있고, 본인만 쓰도록 다른 사람에게 전달하지 말아 주세요. 링크를 요청하지 않으셨다면 이 메일을 무시하셔도 됩니다.")}`;
  return send(args.to, brandSubject("PMF 인터뷰 네트워크 링크"), pmfWrap(body, "PMF 인터뷰 네트워크", "개인 입장 링크"));
}

/** 받은 사람에게: 누가 왜 인터뷰를 요청했는지 */
export function mailPmfRequest(args: { to: string; toName: string; from: PmfPerson; message: string; url: string }) {
  const body = `${lead(hello(args.toName), `PMF 인터뷰 네트워크에서 ${args.from.name}님이 시장성 확인 인터뷰를 요청했습니다.`)}
    ${pmfCard(args.from)}
    ${noteBox(args.message, "요청 메시지")}
    ${button(args.url, "경력 보고 수락·거절하기")}
    ${hint("수락하면 두 분에게 서로의 이메일과 연락처를 알려 드립니다. 거절해도 상대에게는 &lsquo;이번엔 어려움&rsquo;으로만 보입니다.")}`;
  return send(args.to, brandSubject(`${args.from.name}님이 PMF 인터뷰를 요청했습니다`), pmfWrap(body, "PMF 인터뷰 요청", `${args.from.name}님이 보냈습니다`));
}

/** 수락됨: 두 사람에게 각각 상대 연락처를 보낸다 */
export function mailPmfAccepted(args: { to: string; toName: string; other: PmfPerson; email: string; phone: string; requester: boolean; url: string }) {
  const contact: [string, string][] = [
    ["이메일", link(`mailto:${args.email}`, args.email)],
    ["휴대폰", args.phone ? link(`tel:${args.phone.replace(/[^\d+]/g, "")}`, args.phone) : ""],
  ];
  const text = args.requester
    ? `${args.other.name}님이 PMF 인터뷰 요청을 수락했습니다. 아래 연락처로 직접 연락해 인터뷰 일정을 잡아 주세요.`
    : `${args.other.name}님의 PMF 인터뷰 요청을 수락하셨습니다. 상대에게도 연락처를 보냈으니 곧 연락이 올 거예요.`;
  const body = `${lead(hello(args.toName), text)}
    ${pmfCard(args.other, contact)}
    ${button(args.url, "PMF 네트워크 열기")}`;
  return send(args.to, brandSubject(`${args.other.name}님과 PMF 인터뷰 연결`), pmfWrap(body, "PMF 인터뷰 연결", `${args.other.name}님과 연결되었습니다`));
}

/** 거절됨: 요청한 사람에게만, 짧게 */
export function mailPmfDeclined(args: { to: string; toName: string; otherName: string; reply: string; url: string }) {
  const body = `${lead(hello(args.toName), `${args.otherName}님이 이번 PMF 인터뷰는 어렵다고 답했습니다. 네트워크의 다른 참여자에게도 요청해 보세요.`)}
    ${args.reply ? noteBox(args.reply, "남긴 말") : ""}
    ${button(args.url, "다른 참여자 보기")}`;
  return send(args.to, brandSubject("PMF 인터뷰 요청에 대한 답변"), pmfWrap(body, "PMF 인터뷰 답변", `${args.otherName}님의 답변`));
}
