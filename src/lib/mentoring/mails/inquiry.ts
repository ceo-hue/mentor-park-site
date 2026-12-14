import { send } from "./send";
import { brandSubject, button, chip, chips, esc, infoCard, link, mentorOf, noteBox, sectionLabel, wrap } from "./layout";
import { lead } from "./compose";

/** 문의함 메일 (멘토링 요청 · 프로젝트 문의) */


type InquiryMail = {
  mentor: string;
  kind: "mentoring" | "project";
  name: string;
  organization: string;
  email: string;
  phone: string;
  message: string;
  details?: { stage?: string; topics?: string[]; link?: string; eventName?: string; ticket?: number; waitlist?: boolean } | null;
};
const inquiryLabel = (q: InquiryMail) => (q.kind === "project" ? "프로젝트 문의" : "멘토링 요청");
/** 받침에 맞춘 조사: 문의를/문의가, 요청을/요청이 */
const withObject = (q: InquiryMail) => (q.kind === "project" ? "프로젝트 문의를" : "멘토링 요청을");
const withSubject = (q: InquiryMail) => (q.kind === "project" ? "프로젝트 문의가" : "멘토링 요청이");

/** 문의 내용 카드 (멘토 알림과 접수 확인에 같이 쓴다) */
function inquiryCard(q: InquiryMail, withContact: boolean) {
  const d = q.details ?? {};
  return `${sectionLabel(`${inquiryLabel(q)} 내용`)}${infoCard([
    ["이름", esc(q.name)],
    ["소속", esc(q.organization)],
    ["휴대폰", withContact && q.phone ? link(`tel:${q.phone.replace(/[^\d+]/g, "")}`, q.phone) : ""],
    ["이메일", withContact ? link(`mailto:${q.email}`, q.email) : ""],
    ["행사", d.eventName ? chips([chip(d.eventName, "remote"), d.ticket ? chip(d.waitlist ? `대기 (티켓 마감 뒤 ${d.ticket}번째)` : `티켓 ${d.ticket}번`, d.waitlist ? "wait" : "done") : ""].filter(Boolean)) : ""],
    ["현재 단계", d.stage ? chip(d.stage, "in_person") : ""],
    ["관심 분야", d.topics?.length ? chips(d.topics.map((t) => chip(t))) : ""],
    ["참고 링크", d.link ? link(d.link, d.link) : ""],
  ])}${noteBox(q.message, "문의 내용")}`;
}

/** 새 문의 → 멘토에게 */
export function mailNewInquiry(q: InquiryMail, adminUrl: string) {
  const m = mentorOf(q);
  return send(
    m.email,
    brandSubject(`새 ${inquiryLabel(q)} · ${q.organization ? `${q.organization} ` : ""}${q.name}`),
    wrap(q, `${inquiryCard(q, true)}${button(adminUrl, "문의함에서 보기")}`, { type: "internal", word: "NEW INQUIRY", title: `새 ${inquiryLabel(q)}` }),
    [],
    q.email
  );
}

/** 문의 접수 확인 → 문의한 분에게 */
export function mailInquiryReceived(q: InquiryMail) {
  const m = mentorOf(q);
  const hello = lead(`${q.name} 대표님, 안녕하세요.`, `${withObject(q)} 잘 받았습니다. 내용을 확인한 뒤 남겨 주신 연락처로 안내드리겠습니다.`);
  return send(
    q.email,
    brandSubject(`${withSubject(q)} 접수되었습니다`),
    wrap(q, `${hello}${inquiryCard(q, false)}`, { title: `${withSubject(q)} 접수되었습니다`, sub: `${m.name} 멘토가 확인합니다` }),
    [],
    m.email
  );
}
