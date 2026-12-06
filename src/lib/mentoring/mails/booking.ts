import { dateLabel, meetingModeLabel, slotLabel, type Booking, type Proposal } from "../config";
import type { MailKind } from "../mailText";
import { send } from "./send";
import { button, chip, esc, mentorOf, noteBox, sectionLabel, wrap } from "./layout";
import { type ProjectText, type Vars, bookingCard, bookingVars, composed, paragraphs } from "./compose";

/** 예약·제안 메일: 새 신청, 접수, 확정·거절, 추가 안내, 전날 알림, 그룹 */

/** 새 신청 → 해당 멘토에게 (멘토용 알림이라 문구는 고정) */
export function mailNewRequest(b: Booking, adminUrl: string) {
  const m = mentorOf(b);
  return send(
    m.email,
    `[멘토링 신청] ${m.name} 멘토 · ${dateLabel(b.date)} ${b.hour}시 · ${b.org} ${b.name}`,
    wrap(
      b,
      `<p style="margin:0;font-size:15px">신청자 <b>${esc(b.name)}</b> · ${esc(b.org)}<br/>${esc(b.phone)} · ${esc(b.email)}</p>
      ${bookingCard(b)}${noteBox(b.message || "(신청 내용 없음)", "신청 내용")}${button(adminUrl, "관리 화면에서 확정하기")}`,
      { title: "새 멘토링 신청", sub: `${m.name} 멘토 · ${dateLabel(b.date)}` }
    )
  );
}

/** 보냈으면 제목(메일 기록용), 못 보냈으면 false */
const sentSubject = (subject: string) => (ok: boolean) => (ok ? subject : false);

/** 신청 접수 → 멘티에게 */
export function mailReceived(b: Booking, statusUrl: string, project?: ProjectText): Promise<string | false> {
  const c = composed("received", project, bookingVars(b, project));
  return send(b.email, c.subject, wrap(b, `${c.lead}${bookingCard(b)}${button(statusUrl, "신청 상태 확인하기")}`, { title: c.title, sub: c.sub }), [], mentorOf(b).email).then(sentSubject(c.subject));
}

/** 확정·거절·취소 → 멘티에게 (updated: 확정된 예약을 멘토가 최종 확인하고 진행 정보와 함께 다시 안내) */
export function mailDecision(b: Booking, url: string, updated = false, project?: ProjectText): Promise<string | false> {
  const kind: MailKind = b.status === "confirmed" ? (updated ? "updated" : "confirmed") : b.status === "cancelled" ? "cancelled" : "declined";
  const c = composed(kind, project, bookingVars(b, project));
  const again = kind === "declined" || kind === "cancelled";
  const body = `${c.lead}${bookingCard(b)}${noteBox(b.mentor_note)}${button(url, again ? "다른 시간 고르기" : "신청 상태 확인하기")}`;
  return send(b.email, c.subject, wrap(b, body, { title: c.title, sub: c.sub }), [], mentorOf(b).email).then(sentSubject(c.subject));
}

/** 추가 안내 → 멘티에게 (멘토가 쓴 글 + 예약 일정 카드) */
export function mailExtra(b: Booking, subject: string, message: string, url: string): Promise<string | false> {
  const m = mentorOf(b);
  const body = `${paragraphs(message)}${bookingCard(b)}${button(url, "신청 상태 확인하기")}`;
  return send(b.email, subject, wrap(b, body, { title: "멘토링 추가 안내", sub: `${m.name} 멘토 · ${dateLabel(b.date)}` }), [], m.email).then(sentSubject(subject));
}

/** 보내는 날 기준으로 "오늘" · "내일" · "12월 9일 (수)" */
function dayWord(date: string) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
  const tomorrow = new Date(Date.parse(`${today}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  return date === today ? "오늘" : date === tomorrow ? "내일" : dateLabel(date);
}

/** 멘토링 전날 알림 → 멘티에게 (일정 카드 + 신청 상태 링크) */
export function mailReminder(b: Booking, url: string, project?: ProjectText): Promise<string | false> {
  const m = mentorOf(b);
  const day = dayWord(b.date);
  const subject = `[온에어플래닛] ${day} ${slotLabel(b.hour)} ${project?.name || "멘토링"}${b.session_no ? ` ${b.session_no}회차` : ""} 안내`;
  const body = `<p style="margin:0;font-size:17px;font-weight:800">${esc(b.name)} 대표님, 안녕하세요.</p>
    <p style="margin:12px 0 0;color:#33405a">${esc(day)} ${esc(m.name)} 멘토와의 멘토링이 있습니다. 아래 일정과 ${b.meeting_mode === "remote" ? "접속 링크" : "장소"}를 확인해 주세요.</p>
    ${bookingCard(b)}${noteBox(b.mentor_note)}${button(url, "신청 상태 확인하기")}
    <p style="margin:6px 0 0;font-size:13px;color:#56607a">일정이 어려워졌다면 이 메일에 회신해 주세요.</p>`;
  return send(b.email, subject, wrap(b, body, { title: `${day} 멘토링이 있습니다`, sub: `${m.name} 멘토 · ${dateLabel(b.date)} ${slotLabel(b.hour)}` }), [], m.email).then(sentSubject(subject));
}

/** 그룹 멘토링 전날 알림 → 신청자에게 */
export function mailGroupReminder(args: { mentor: string; to: string; name: string; projectName: string; date: string; group: { name: string; when: string; mode?: "in_person" | "remote"; place?: string; note?: string; mentors: string[] } }): Promise<string | false> {
  const row = (k: string, v: string) =>
    `<tr><td style="padding:5px 0;width:74px;font-size:13px;color:#56607a;vertical-align:top">${k}</td><td style="padding:5px 0;font-size:14px;font-weight:700;color:#0a0f1c">${v}</td></tr>`;
  const g = args.group;
  const isLink = (s: string) => /^https?:\/\//i.test(s);
  const card = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:10px;border:1px solid #e3e9f6;border-radius:16px;background:#f8faff"><tr><td style="padding:12px 18px">
      <p style="margin:0 0 4px">${chip(g.name, "ink")}${g.mode ? ` ${chip(meetingModeLabel(g.mode), g.mode)}` : ""}</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        ${g.when ? row("일정", esc(g.when)) : ""}
        ${g.place ? row(isLink(g.place) ? "접속" : "장소", isLink(g.place) ? `<a href="${esc(g.place)}" style="color:#215a98">${esc(g.place)}</a>` : esc(g.place)) : ""}
        ${g.mentors.length ? row("담당 멘토", esc(g.mentors.join(", "))) : ""}
        ${g.note ? row("안내", `<span style="white-space:pre-wrap;font-weight:600">${esc(g.note)}</span>`) : ""}
      </table></td></tr></table>`;
  const day = dayWord(args.date);
  const subject = `[온에어플래닛] ${day} ${args.projectName} ${g.name} 그룹 멘토링 안내`;
  const body = `<p style="margin:0;font-size:17px;font-weight:800">${esc(args.name)} 대표님, 안녕하세요.</p>
    <p style="margin:12px 0 0;color:#33405a">${esc(day)} ${esc(args.projectName)} 그룹 멘토링이 있습니다. 아래 일정에 맞춰 참석해 주세요.</p>
    ${sectionLabel("참석할 그룹")}${card}
    <p style="margin:18px 0 0;font-size:13px;color:#56607a">참석이 어려워졌다면 이 메일에 회신해 주세요.</p>`;
  return send(args.to, subject, wrap(args, body, { title: `${day} 그룹 멘토링이 있습니다`, sub: args.projectName }), [], mentorOf(args).email).then(sentSubject(subject));
}

/** 그룹 멘토링 신청 확정 → 멘티에게 (신청한 그룹 카드: 일정·장소·담당 멘토) */
export function mailGroupJoined(args: {
  mentor: string;
  to: string;
  name: string;
  projectName: string;
  groupMode: "session" | "team";
  groups: { name: string; when: string; mode?: "in_person" | "remote"; place?: string; note?: string; mentors: string[] }[];
}): Promise<string | false> {
  const row = (k: string, v: string) =>
    `<tr><td style="padding:5px 0;width:74px;font-size:13px;color:#56607a;vertical-align:top">${k}</td><td style="padding:5px 0;font-size:14px;font-weight:700;color:#0a0f1c">${v}</td></tr>`;
  const isLink = (s: string) => /^https?:\/\//i.test(s);
  const cards = args.groups
    .map(
      (g) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:10px;border:1px solid #e3e9f6;border-radius:16px;background:#f8faff"><tr><td style="padding:12px 18px">
        <p style="margin:0 0 4px">${chip(g.name, "ink")}${g.mode ? ` ${chip(meetingModeLabel(g.mode), g.mode)}` : ""}</p>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          ${g.when ? row("일정", esc(g.when)) : ""}
          ${g.place ? row(isLink(g.place) ? "접속" : "장소", isLink(g.place) ? `<a href="${esc(g.place)}" style="color:#215a98">${esc(g.place)}</a>` : esc(g.place)) : ""}
          ${g.mentors.length ? row("담당 멘토", esc(g.mentors.join(", "))) : ""}
          ${g.note ? row("안내", `<span style="white-space:pre-wrap;font-weight:600">${esc(g.note)}</span>`) : ""}
        </table></td></tr></table>`
    )
    .join("");
  const subject = `[온에어플래닛] ${args.projectName} 그룹 멘토링 신청이 확정되었습니다`;
  const body = `<p style="margin:0;font-size:17px;font-weight:800">${esc(args.name)} 대표님, 안녕하세요.</p>
    <p style="margin:12px 0 0;color:#33405a">${esc(args.projectName)} 그룹 멘토링 신청이 확정되었습니다. ${args.groupMode === "team" ? "프로젝트 동안 아래 그룹으로 함께합니다." : "아래 일정에 맞춰 참석해 주세요."}</p>
    ${sectionLabel(args.groupMode === "team" ? "배정된 그룹" : "신청한 그룹")}${cards}
    <p style="margin:18px 0 0;font-size:13px;color:#56607a">일정 변경이나 취소가 필요하면 이 메일에 회신해 주세요.</p>`;
  return send(args.to, subject, wrap(args, body, { title: "그룹 멘토링 신청 확정", sub: args.projectName }), [], mentorOf(args).email).then(sentSubject(subject));
}

export const optionList = (p: Proposal) =>
  `${sectionLabel("제안한 시간")}<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${p.options
    .map(
      (o, i) =>
        `<tr><td style="padding:0 0 8px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e3e9f6;border-radius:12px;background:#f8faff"><tr><td style="padding:10px 14px;font-size:14px">${chip(`${i + 1}안`, "ink")} <b>${esc(dateLabel(o.date))}</b> ${esc(slotLabel(o.hour))}</td></tr></table></td></tr>`
    )
    .join("")}</table>`;

export const proposalVars = (p: Proposal, project: ProjectText): Vars => ({
  이름: p.name,
  소속: p.org,
  멘토: mentorOf(p).name,
  프로젝트: project?.name || "멘토링",
  소개: project?.intro ?? "",
  일시: "",
  회차: "",
  방식: meetingModeLabel(p.meeting_mode),
  장소: "",
  접속링크: "",
});

/** 역제안 → 해당 멘토에게 (멘토용, 문구 고정) */
export function mailNewProposal(p: Proposal, adminUrl: string) {
  const m = mentorOf(p);
  return send(
    m.email,
    `[멘토링 역제안] ${m.name} 멘토 · ${p.org} ${p.name} · 후보 ${p.options.length}개`,
    wrap(
      p,
      `<p style="margin:0;font-size:15px">신청자 <b>${esc(p.name)}</b> · ${esc(p.org)}<br/>${esc(p.phone)} · ${esc(p.email)} · ${meetingModeLabel(p.meeting_mode)}</p>
      ${optionList(p)}${noteBox(p.message, "제안 내용")}${button(adminUrl, "관리 화면에서 시간 고르기")}`,
      { title: "멘티가 다른 시간을 제안했습니다", sub: `${m.name} 멘토` }
    )
  );
}

/** 역제안 접수 → 멘티에게 */
export function mailProposalReceived(p: Proposal, statusUrl: string, project?: ProjectText) {
  const c = composed("proposal_received", project, proposalVars(p, project));
  return send(p.email, c.subject, wrap(p, `${c.lead}${optionList(p)}${button(statusUrl, "제안 상태 확인하기")}`, { title: c.title, sub: c.sub }), [], mentorOf(p).email);
}

/** 역제안 거절 → 멘티에게 */
export function mailProposalDeclined(p: Proposal, statusUrl: string, project?: ProjectText) {
  const c = composed("proposal_declined", project, proposalVars(p, project));
  return send(p.email, c.subject, wrap(p, `${c.lead}${optionList(p)}${noteBox(p.mentor_note)}${button(statusUrl, "제안 상태 확인하기")}`, { title: c.title, sub: c.sub }), [], mentorOf(p).email);
}
