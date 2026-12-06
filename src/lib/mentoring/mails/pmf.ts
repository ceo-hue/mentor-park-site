import { defaultMentor } from "@/content/mentors";
import { send } from "./send";
import { button, chip, esc, noteBox, wrap } from "./layout";

/** PMF 인터뷰 네트워크 메일 */

type PmfPerson = { name: string; company: string; title: string; kind: "mentor" | "mentee"; item: string; target: string };
const pmfWho = (p: PmfPerson) => `${p.name}${p.title ? ` ${p.title}` : ""}${p.company ? ` · ${p.company}` : ""}`;
function pmfCard(p: PmfPerson, extra = "") {
  const row = (k: string, v: string) =>
    v ? `<tr><td style="padding:4px 0;width:74px;font-size:13px;color:#56607a;vertical-align:top">${k}</td><td style="padding:4px 0;font-size:14px;font-weight:700;color:#0a0f1c">${v}</td></tr>` : "";
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:12px;border:1px solid #e3e9f6;border-radius:16px;background:#f8faff"><tr><td style="padding:12px 18px">
    <p style="margin:0 0 4px">${chip(p.kind === "mentor" ? "멘토" : "멘티", "ink")} <b style="font-size:15px">${esc(pmfWho(p))}</b></p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${row("아이템", esc(p.item))}${row("타깃 고객", esc(p.target))}${extra}</table>
  </td></tr></table>`;
}
const pmfWrap = (body: string, title: string, sub?: string) => wrap({ mentor: defaultMentor.slug }, body, { title, sub });

/** 로그인 링크 (링크가 곧 열쇠라 30일 동안만 쓴다) */
export function mailPmfLink(args: { to: string; name: string; url: string }) {
  const body = `<p style="margin:0;font-size:17px;font-weight:800">${esc(args.name || "대표")}님, 안녕하세요.</p>
    <p style="margin:12px 0 0;color:#33405a">PMF 인터뷰 네트워크에 들어가는 개인 링크입니다. 참여에 동의한 멘토·멘티의 경력과 아이템을 보고, 서로 시장성을 확인하는 인터뷰를 요청할 수 있습니다.</p>
    ${button(args.url, "PMF 네트워크 열기")}
    <p style="margin:14px 0 0;font-size:13px;color:#56607a">이 링크는 30일 동안 쓸 수 있고, 본인만 쓰도록 다른 사람에게 전달하지 말아 주세요. 링크를 요청하지 않으셨다면 이 메일을 무시하셔도 됩니다.</p>`;
  return send(args.to, "[온에어플래닛] PMF 인터뷰 네트워크 링크", pmfWrap(body, "PMF 인터뷰 네트워크"));
}

/** 받은 사람에게: 누가 왜 인터뷰를 요청했는지 */
export function mailPmfRequest(args: { to: string; toName: string; from: PmfPerson; message: string; url: string }) {
  const body = `<p style="margin:0;font-size:17px;font-weight:800">${esc(args.toName)}님, 안녕하세요.</p>
    <p style="margin:12px 0 0;color:#33405a">PMF 인터뷰 네트워크에서 <b>${esc(args.from.name)}</b>님이 시장성 확인 인터뷰를 요청했습니다.</p>
    ${pmfCard(args.from)}
    ${noteBox(args.message, "요청 메시지")}
    ${button(args.url, "경력 보고 수락·거절하기")}
    <p style="margin:14px 0 0;font-size:13px;color:#56607a">수락하면 두 분에게 서로의 이메일과 연락처를 알려 드립니다. 거절해도 상대에게는 &lsquo;이번엔 어려움&rsquo;으로만 보입니다.</p>`;
  return send(args.to, `[온에어플래닛] ${args.from.name}님이 PMF 인터뷰를 요청했습니다`, pmfWrap(body, "PMF 인터뷰 요청", "PMF 인터뷰 네트워크"));
}

/** 수락됨: 두 사람에게 각각 상대 연락처를 보낸다 */
export function mailPmfAccepted(args: { to: string; toName: string; other: PmfPerson; email: string; phone: string; requester: boolean; url: string }) {
  const contact =
    `<tr><td style="padding:4px 0;width:74px;font-size:13px;color:#56607a">이메일</td><td style="padding:4px 0;font-size:14px;font-weight:700"><a href="mailto:${esc(args.email)}" style="color:#215a98;text-decoration:none">${esc(args.email)}</a></td></tr>`
    + (args.phone ? `<tr><td style="padding:4px 0;width:74px;font-size:13px;color:#56607a">연락처</td><td style="padding:4px 0;font-size:14px;font-weight:700"><a href="tel:${esc(args.phone.replace(/[^\d+]/g, ""))}" style="color:#215a98;text-decoration:none">${esc(args.phone)}</a></td></tr>` : "");
  const lead = args.requester
    ? `<b>${esc(args.other.name)}</b>님이 PMF 인터뷰 요청을 수락했습니다. 아래 연락처로 직접 연락해 인터뷰 일정을 잡아 주세요.`
    : `<b>${esc(args.other.name)}</b>님의 PMF 인터뷰 요청을 수락하셨습니다. 상대에게도 연락처를 보냈으니 곧 연락이 올 거예요.`;
  const body = `<p style="margin:0;font-size:17px;font-weight:800">${esc(args.toName)}님, 안녕하세요.</p>
    <p style="margin:12px 0 0;color:#33405a">${lead}</p>
    ${pmfCard(args.other, contact)}
    ${button(args.url, "PMF 네트워크 열기")}`;
  return send(args.to, `[온에어플래닛] ${args.other.name}님과 PMF 인터뷰 연결`, pmfWrap(body, "PMF 인터뷰 연결", "PMF 인터뷰 네트워크"));
}

/** 거절됨: 요청한 사람에게만, 짧게 */
export function mailPmfDeclined(args: { to: string; toName: string; otherName: string; reply: string; url: string }) {
  const body = `<p style="margin:0;font-size:17px;font-weight:800">${esc(args.toName)}님, 안녕하세요.</p>
    <p style="margin:12px 0 0;color:#33405a">${esc(args.otherName)}님이 이번 PMF 인터뷰는 어렵다고 답했습니다. 네트워크의 다른 참여자에게도 요청해 보세요.</p>
    ${args.reply ? noteBox(args.reply, "남긴 말") : ""}
    ${button(args.url, "다른 참여자 보기")}`;
  return send(args.to, `[온에어플래닛] PMF 인터뷰 요청에 대한 답변`, pmfWrap(body, "PMF 인터뷰 답변", "PMF 인터뷰 네트워크"));
}
