import { send } from "./send";
import { brandSubject, button, chip, chips, esc, hint, infoCard, link, mentorOf, noteBox, sectionLabel, wrap } from "./layout";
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
  details?: { mode?: string; stage?: string; topics?: string[]; link?: string; eventName?: string; ticket?: number; waitlist?: boolean } | null;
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
    ["행사", d.eventName ? chips([chip(d.eventName, "remote"), d.ticket ? chip("신청 #" + d.ticket + (d.waitlist ? " · 대기" : " · 티켓 배정"), d.waitlist ? "wait" : "done") : ""].filter(Boolean)) : ""],
    ["협업 방식", d.mode ? chip(d.mode) : ""],
    ["현재 단계", d.stage ? chip(d.stage, "in_person") : ""],
    ["관심 분야", d.topics?.length ? chips(d.topics.map((t) => chip(t))) : ""],
    ["참고 링크", d.link ? link(d.link, d.link) : ""],
  ])}${noteBox(q.message, "문의 내용")}`;
}

/** 새 문의 → 멘토에게. matched가 있으면 관리자가 다른 멘토의 신청을 이 멘토에게 매칭한 것 (이전 멘토 이름 · 사유를 함께 알린다) */
export function mailNewInquiry(q: InquiryMail, adminUrl: string, matched?: { from: string; reason: string }) {
  const m = mentorOf(q);
  const title = matched ? "관리자가 매칭한 멘토링 요청" : `새 ${inquiryLabel(q)}`;
  const intro = matched
    ? lead(`${m.name} 멘토님, 안녕하세요.`, `${matched.from} 멘토가 받았던 신청을 관리자가 멘토님께 매칭했습니다. 내용을 확인하고 신청자에게 연락해 주세요.`) + noteBox(matched.reason, "변경 사유")
    : "";
  return send(
    m.email,
    brandSubject(`${title} · ${q.organization ? `${q.organization} ` : ""}${q.name}`),
    wrap(q, `${intro}${inquiryCard(q, true)}${button(adminUrl, "문의함에서 보기")}`, { type: "internal", word: matched ? "MATCHED" : "NEW INQUIRY", title }),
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

/** 변경 안내에만 재선택 링크를 넣는다. */
export function mailEventRequestCancelled(q: InquiryMail, t: { eventUrl: string; reason: string; until?: string; ticket?: number; final?: boolean; waiting?: boolean }) {
  const m = mentorOf(q);
  const event = q.details?.eventName ?? "행사";
  const title = t.final ? "멘토링 신청이 취소되었습니다" : "다른 멘토를 선택해 주세요";
  const effect = t.final
    ? t.waiting ? "대기 신청이 취소되었습니다. 배정된 티켓은 없습니다." : "신청이 취소되어 티켓 1장이 반환되었습니다."
    : t.waiting ? "대기 순번은 그대로 유지됩니다." : "배정된 티켓은 그대로 유지됩니다.";
  const hello = lead(q.name + " 대표님, 안녕하세요.", event + " · 신청 #" + (t.ticket ?? q.details?.ticket ?? "") + "\n" + effect);
  const card = sectionLabel("신청 정보") + infoCard([
    ["행사", chips([chip(event, "remote")])], ["요청한 멘토", esc(m.name) + " 멘토"],
    ["이름", esc(q.name)], ["소속", esc(q.organization)],
  ]);
  const until = t.until ? Number(t.until.slice(5, 7)) + "월 " + Number(t.until.slice(8, 10)) + "일까지 " : "";
  const action = t.final ? "" : button(t.eventUrl, "다른 멘토 고르기") + hint(esc(until) + "위 버튼에서 멘토를 변경해 주세요.");
  return send(q.email, brandSubject(event + " " + title),
    wrap(q, hello + noteBox(t.reason, t.final ? "취소 사유" : "변경 사유") + card + action,
      { title, sub: effect }), [], m.email);
}

/** 관리자가 다른 멘토를 매칭했다는 안내 → 신청자에게 (q.mentor는 새 멘토. 멘토 카드는 메일 틀이 보여 준다) */
export function mailEventMentorMatched(q: InquiryMail, t: { from: string; reason: string; ticket?: number; waiting?: boolean; profileUrl: string }) {
  const m = mentorOf(q);
  const event = q.details?.eventName ?? "행사";
  const title = m.name + " 멘토와 매칭되었습니다";
  const kept = t.waiting ? "대기 순번은 그대로 유지됩니다." : "배정된 티켓은 그대로 유지됩니다.";
  const hello = lead(q.name + " 대표님, 안녕하세요.",
    event + " · 신청 #" + (t.ticket ?? q.details?.ticket ?? "") + "\n담당 멘토가 " + m.name + " 멘토로 바뀌었습니다. " + kept);
  const card = sectionLabel("신청 정보", "REQUEST") + infoCard([
    ["행사", chips([chip(event, "remote")])], ["새 멘토", esc(m.name) + " 멘토"], ["이전 멘토", esc(t.from) + " 멘토"],
    ["이름", esc(q.name)], ["소속", esc(q.organization)],
  ]);
  const next = t.waiting ? "티켓이 배정되면 새 멘토가 남겨 주신 연락처로 연락드립니다. 다시 신청하지 않으셔도 됩니다."
    : "새 멘토가 남겨 주신 연락처로 연락드립니다. 다시 신청하지 않으셔도 됩니다.";
  return send(q.email, brandSubject(event + " " + title),
    wrap(q, hello + noteBox(t.reason, "변경 사유") + card + button(t.profileUrl, "멘토 프로필 보기") + hint(next),
      { title, sub: kept }), [], m.email);
}
