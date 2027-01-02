import { bookingTimeLabel, dateLabel, meetingModeLabel, slotLabel, type Booking, type Proposal } from "../config";
import type { MailKind } from "../mailText";
import { send } from "./send";
import { brandSubject, button, chip, esc, hint, infoCard, link, listCards, mentorOf, noteBox, sectionLabel, statusButtons, wrap } from "./layout";
import { type ProjectText, type Vars, bookingCard, bookingVars, composed, lead, paragraphs } from "./compose";
import { affectsAttendance, changedObject, changedSubject, unionLabels, type GroupChange } from "../groupChange";

/** 예약·제안 메일: 새 신청, 접수, 확정·거절, 추가 안내, 전날 알림, 그룹 */

/** 새 신청 → 해당 멘토에게 (멘토용 알림이라 문구는 고정) */
export function mailNewRequest(b: Booking, adminUrl: string) {
  const m = mentorOf(b);
  return send(
    m.email,
    brandSubject(`새 멘토링 신청 · ${dateLabel(b.date)} ${b.hour}시 · ${b.org} ${b.name}`),
    wrap(
      b,
      `${applicant(b.name, b.org, b.phone, b.email)}${bookingCard(b)}${noteBox(b.message || "(신청 내용 없음)", "신청 내용")}${button(adminUrl, "관리 화면에서 확정하기")}`,
      { type: "internal", word: "NEW REQUEST", title: "새 멘토링 신청" }
    )
  );
}

/** 신청자 정보 카드 (멘토 알림용) */
export const applicant = (name: string, org: string, phone: string, email: string, extra: [string, string][] = []) =>
  `${sectionLabel("신청자")}${infoCard([["이름", esc(name)], ["소속", esc(org)], ["휴대폰", phone ? link(`tel:${phone.replace(/[^\d+]/g, "")}`, phone) : ""], ["이메일", email ? link(`mailto:${email}`, email) : ""], ...extra])}`;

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
  const body = `${c.lead}${bookingCard(b)}${noteBox(b.mentor_note)}${again ? button(url, "다른 시간 고르기") : statusButtons(url)}`;
  return send(b.email, c.subject, wrap(b, body, { title: c.title, sub: c.sub }), [], mentorOf(b).email).then(sentSubject(c.subject));
}

/** 추가 안내 → 멘티에게 (멘토가 쓴 글 + 예약 일정 카드) */
export function mailExtra(b: Booking, rawSubject: string, message: string, url: string): Promise<string | false> {
  const m = mentorOf(b);
  const subject = brandSubject(rawSubject);
  const body = `${paragraphs(message, true)}${bookingCard(b)}${statusButtons(url)}`;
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
  const mail = buildReminder(b, url, project);
  return send(b.email, mail.subject, mail.html, [], mail.replyTo).then(sentSubject(mail.subject));
}

/** 전날 알림 메일을 만든다 (보내기·예약메일 미리보기가 함께 쓴다) */
export function buildReminder(b: Booking, url: string, project?: ProjectText) {
  const m = mentorOf(b);
  const day = dayWord(b.date);
  const subject = brandSubject(`${day} ${bookingTimeLabel(b)} ${project?.name || "멘토링"}${b.session_no ? ` ${b.session_no}회차` : ""} 안내`);
  const body = `${lead(`${b.name} 대표님, 안녕하세요.`, `${day} ${m.name} 멘토와의 멘토링이 있습니다. 아래 일정과 ${b.meeting_mode === "remote" ? "접속 링크" : "장소"}를 확인해 주세요.`)}
    ${bookingCard(b)}${noteBox(b.mentor_note)}${statusButtons(url)}
    ${hint("일정이 어려워졌다면 이 메일에 회신해 주세요.")}`;
  return { subject, html: wrap(b, body, { title: `${day} 멘토링이 있습니다`, sub: `${m.name} 멘토 · ${dateLabel(b.date)} ${bookingTimeLabel(b)}` }), replyTo: m.email };
}

type GroupInfo = { name: string; when: string; mode?: "in_person" | "remote"; place?: string; note?: string; mentors: string[] };
/** 그룹 카드: 그룹 이름·방식 칩 + 일정·장소·담당 멘토·안내 */
function groupCard(g: GroupInfo, gap = 0) {
  const isLink = (s: string) => /^https?:\/\//i.test(s);
  return infoCard(
    [
      ["일정", g.when ? esc(g.when) : ""],
      [g.place && isLink(g.place) ? "접속" : "장소", g.place ? (isLink(g.place) ? link(g.place, g.place) : esc(g.place)) : ""],
      ["담당 멘토", esc(g.mentors.join(", "))],
      ["안내", g.note ? `<span style="white-space:pre-wrap;font-weight:400">${esc(g.note)}</span>` : ""],
    ],
    { topTag: "GROUP", top: `${esc(g.name)}${g.mode ? `&nbsp; ${chip(meetingModeLabel(g.mode), g.mode)}` : ""}`, gap }
  );
}

/** 그룹 멘토링 전날 알림 → 신청자에게 */
export function mailGroupReminder(args: { mentor: string; to: string; name: string; projectName: string; date: string; group: GroupInfo }): Promise<string | false> {
  const mail = buildGroupReminder(args);
  return send(args.to, mail.subject, mail.html, [], mail.replyTo).then(sentSubject(mail.subject));
}

/** 그룹 멘토링 전날 알림 메일을 만든다 (보내기·예약메일 미리보기가 함께 쓴다) */
export function buildGroupReminder(args: { mentor: string; to: string; name: string; projectName: string; date: string; group: GroupInfo }) {
  const g = args.group;
  const day = dayWord(args.date);
  const subject = brandSubject(`${day} ${args.projectName} ${g.name} 그룹 멘토링 안내`);
  const body = `${lead(`${args.name} 대표님, 안녕하세요.`, `${day} ${args.projectName} 그룹 멘토링이 있습니다. 아래 일정에 맞춰 참석해 주세요.`)}
    ${sectionLabel("참석할 그룹")}${groupCard(g)}
    ${hint("참석이 어려워졌다면 이 메일에 회신해 주세요.")}`;
  return { subject, html: wrap(args, body, { title: `${day} 그룹 멘토링이 있습니다`, sub: args.projectName }), replyTo: mentorOf(args).email };
}

/** 그룹 내용 변경 → 그 그룹 신청자에게. 무엇이 바뀌었는지 그대로 말한다 ("장소가 바뀌었습니다").
 *  바뀐 칸은 전 → 후로 보이고, 아래에 새 그룹 카드가 붙는다. 멘토가 저장 전 확인창에서 보내기를 고르면 나간다 */
export function mailGroupChanged(args: { mentor: string; to: string; name: string; projectName: string; groups: { group: GroupInfo; changes: GroupChange[] }[] }): Promise<string | false> {
  const one = args.groups.length === 1 ? args.groups[0] : null;
  const labels = unionLabels(args.groups.map((g) => g.changes));
  const what = changedSubject(labels);
  const where = one ? `${args.projectName} ${one.group.name}` : `${args.projectName} 그룹 멘토링`;
  const subject = brandSubject(`${where} ${what} 바뀌었습니다`);
  const none = (v: string) => (v ? esc(v) : `<span style="color:#8a94a6">없음</span>`);
  // 바뀐 칸마다 전 → 후 (안내 글은 길어서 새 카드에서 본다)
  const changeCard = (changes: GroupChange[]) =>
    infoCard(
      changes.map((c): [string, string] => [
        c.label,
        c.field === "note" ? "아래 그룹 안내를 확인해 주세요" : `<span style="color:#8a94a6;text-decoration:line-through">${none(c.before)}</span> → <b>${none(c.after)}</b>`,
      ]),
      { topTag: "CHANGE", top: `${esc(changedSubject(changes.map((c) => c.label)))} 바뀌었습니다` }
    );
  // 날짜·시간·방식·장소가 바뀌었으면 참석 여부를 묻는다
  const attend = unionLabels(args.groups.map((g) => g.changes.filter((c) => affectsAttendance([c]))));
  const blocks = args.groups.map(({ group, changes }) => `${sectionLabel(group.name)}${changeCard(changes)}${groupCard(group, 8)}`).join(`<div style="height:8px"></div>`);
  const body = `${lead(`${args.name} 대표님, 안녕하세요.`, `신청하신 ${where}의 ${what} 바뀌었습니다. 바뀐 ${changedObject(labels)} 확인해 주세요.`)}
    ${blocks}
    ${hint(attend.length ? `${changedSubject(attend)} 바뀌어 참석이 어렵다면 이 메일에 회신해 주세요.` : "궁금한 점이 있으면 이 메일에 회신해 주세요.")}`;
  return send(args.to, subject, wrap(args, body, { title: `${what} 바뀌었습니다`, sub: one ? `${args.projectName} · ${one.group.name}` : args.projectName }), [], mentorOf(args).email).then(sentSubject(subject));
}

/** 그룹 멘토링 신청 확정 → 멘티에게 (신청한 그룹 카드: 일정·장소·담당 멘토) */
export function mailGroupJoined(args: {
  mentor: string;
  to: string;
  name: string;
  projectName: string;
  groupMode: "session" | "team";
  groups: GroupInfo[];
}): Promise<string | false> {
  const subject = brandSubject(`${args.projectName} 그룹 멘토링 신청이 확정되었습니다`);
  const body = `${lead(`${args.name} 대표님, 안녕하세요.`, `${args.projectName} 그룹 멘토링 신청이 확정되었습니다. ${args.groupMode === "team" ? "멘토링 동안 아래 그룹으로 함께합니다." : "아래 일정에 맞춰 참석해 주세요."}`)}
    ${sectionLabel(args.groupMode === "team" ? "배정된 그룹" : "신청한 그룹")}${args.groups.map((g, i) => groupCard(g, i ? 8 : 0)).join("")}
    ${hint("일정 변경이나 취소가 필요하면 이 메일에 회신해 주세요.")}`;
  return send(args.to, subject, wrap(args, body, { title: "그룹 멘토링 신청 확정", sub: args.projectName }), [], mentorOf(args).email).then(sentSubject(subject));
}

export const optionList = (p: Proposal) =>
  `${sectionLabel("제안한 시간")}${listCards(p.options.map((o, i) => `${chip(`${i + 1}안`, "ink")} <b>${esc(dateLabel(o.date))}</b> ${esc(slotLabel(o.hour))}`))}`;

export const proposalVars = (p: Proposal, project: ProjectText): Vars => ({
  이름: p.name,
  소속: p.org,
  멘토: mentorOf(p).name,
  멘토링: project?.name || "멘토링",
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
    brandSubject(`새 시간 제안 · ${p.org} ${p.name} · 후보 ${p.options.length}개`),
    wrap(
      p,
      `${applicant(p.name, p.org, p.phone, p.email, [["방식", esc(meetingModeLabel(p.meeting_mode))]])}
      ${optionList(p)}${noteBox(p.message, "제안 내용")}${button(adminUrl, "관리 화면에서 시간 고르기")}`,
      { type: "internal", word: "NEW PROPOSAL", title: "멘티가 다른 시간을 제안했습니다" }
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
