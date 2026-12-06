import { send } from "./send";
import { button, chip, esc, mentorOf, noteBox, sectionLabel, wrap } from "./layout";

/** 문의함 메일 (멘토링 요청 · 프로젝트 문의) */


type InquiryMail = {
  mentor: string;
  kind: "mentoring" | "project";
  name: string;
  organization: string;
  email: string;
  phone: string;
  message: string;
  details?: { stage?: string; topics?: string[]; link?: string } | null;
};
const inquiryLabel = (q: InquiryMail) => (q.kind === "project" ? "프로젝트 문의" : "멘토링 요청");
/** 받침에 맞춘 조사: 문의를/문의가, 요청을/요청이 */
const withObject = (q: InquiryMail) => (q.kind === "project" ? "프로젝트 문의를" : "멘토링 요청을");
const withSubject = (q: InquiryMail) => (q.kind === "project" ? "프로젝트 문의가" : "멘토링 요청이");

/** 문의 내용 카드 (멘토 알림과 접수 확인에 같이 쓴다) */
function inquiryCard(q: InquiryMail, withContact: boolean) {
  const row = (k: string, v: string) =>
    `<tr><td style="padding:6px 0;width:84px;font-size:13px;color:#56607a;vertical-align:top">${k}</td><td style="padding:6px 0;font-size:14px;font-weight:700;color:#0a0f1c">${v}</td></tr>`;
  const d = q.details ?? {};
  return `${sectionLabel(`${inquiryLabel(q)} 내용`)}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e3e9f6;border-radius:16px;background:#f8faff"><tr><td style="padding:10px 18px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        ${row("이름", esc(q.name))}
        ${q.organization ? row("소속", esc(q.organization)) : ""}
        ${withContact ? row("연락처", `${esc(q.phone)}<br/><a href="mailto:${esc(q.email)}" style="color:#215a98;text-decoration:none">${esc(q.email)}</a>`) : ""}
        ${d.stage ? row("현재 단계", esc(d.stage)) : ""}
        ${d.topics?.length ? row("관심 분야", d.topics.map((t) => chip(t)).join(" ")) : ""}
        ${d.link ? row("참고 링크", `<a href="${esc(d.link)}" style="color:#215a98;word-break:break-all">${esc(d.link)}</a>`) : ""}
      </table>
    </td></tr></table>
    ${noteBox(q.message, "문의 내용")}`;
}

/** 새 문의 → 멘토에게 */
export function mailNewInquiry(q: InquiryMail, adminUrl: string) {
  const m = mentorOf(q);
  return send(
    m.email,
    `[${inquiryLabel(q)}] ${q.organization ? `${q.organization} ` : ""}${q.name}`,
    wrap(q, `${inquiryCard(q, true)}${button(adminUrl, "문의함에서 보기")}`, { title: `새 ${inquiryLabel(q)}`, sub: `${q.organization ? `${q.organization} · ` : ""}${q.name}` }),
    [],
    q.email
  );
}

/** 문의 접수 확인 → 문의한 분에게 */
export function mailInquiryReceived(q: InquiryMail) {
  const m = mentorOf(q);
  const lead = `<p style="margin:0 0 6px">${esc(q.name)} 대표님, 안녕하세요.</p>
    <p style="margin:0 0 4px">${esc(withObject(q))} 잘 받았습니다. 내용을 확인한 뒤 남겨 주신 연락처로 안내드리겠습니다.</p>`;
  return send(
    q.email,
    `[온에어플래닛] ${withSubject(q)} 접수되었습니다`,
    wrap(q, `${lead}${inquiryCard(q, false)}`, { title: `${withSubject(q)} 접수되었습니다`, sub: `${m.name} 멘토가 확인합니다` }),
    [],
    m.email
  );
}
