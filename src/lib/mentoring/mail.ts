import { dateLabel, meetingModeLabel, slotLabel, type Booking, type Proposal } from "./config";
import { defaultMentor, findMentor } from "@/content/mentors";

/**
 * 이메일 발송. 아래 순서로 설정된 것을 쓴다. 둘 다 없으면 보내지 않고 서버 로그만 남긴다.
 * 1) Gmail(구글 워크스페이스): SMTP_USER(예: ceo@onairplanet.com) + SMTP_PASS(구글 앱 비밀번호)
 * 2) Resend: RESEND_API_KEY + MAIL_FROM (도메인 인증 필요)
 * MAIL_FROM은 보내는 이름 표시용 (예: "온에어플래닛 멘토링 <ceo@onairplanet.com>")
 */
export type MailAttachment = { filename: string; content: Buffer; cid?: string };

export const mailEnabled = () => Boolean((process.env.SMTP_USER && process.env.SMTP_PASS) || (process.env.RESEND_API_KEY && process.env.MAIL_FROM));
export const mailSender = () => process.env.MAIL_FROM || (process.env.SMTP_USER ? `온에어플래닛 멘토링 <${process.env.SMTP_USER}>` : "");

let transport: import("nodemailer").Transporter | null = null;
async function smtp() {
  if (!transport) {
    const nodemailer = await import("nodemailer");
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST || "smtp.gmail.com",
      port: 465,
      secure: true,
      // 구글 앱 비밀번호는 "abcd efgh ijkl mnop"처럼 띄어 보여 주므로 공백을 지운다
      auth: { user: process.env.SMTP_USER?.trim(), pass: process.env.SMTP_PASS?.replace(/\s+/g, "") },
    });
  }
  return transport;
}

/** 보냈으면 true */
export async function send(to: string, subject: string, html: string, attachments: MailAttachment[] = [], replyTo?: string): Promise<boolean> {
  try {
    if (process.env.SMTP_USER && process.env.SMTP_PASS) {
      await (await smtp()).sendMail({
        from: mailSender(),
        to,
        replyTo,
        subject,
        html,
        attachments: attachments.map((a) => ({ filename: a.filename, content: a.content, cid: a.cid })),
      });
      return true;
    }
    const key = process.env.RESEND_API_KEY;
    const from = process.env.MAIL_FROM;
    if (key && from) {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from,
          to,
          subject,
          html,
          reply_to: replyTo,
          attachments: attachments.map((a) => ({ filename: a.filename, content: a.content.toString("base64"), content_id: a.cid })),
        }),
      });
      if (!res.ok) console.error(`[mentoring mail failed] ${res.status}`);
      return res.ok;
    }
    console.info(`[mentoring mail skipped] to=${to} subject=${subject}`);
    return false;
  } catch (e) {
    console.error("[mentoring mail error]", e);
    return false;
  }
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const when = (b: Booking) => `${dateLabel(b.date)} ${slotLabel(b.hour)} · ${meetingModeLabel(b.meeting_mode)}${b.session_no ? ` · ${b.session_no}회차` : ""}`;
const mentorOf = (b: { mentor: string }) => findMentor(b.mentor) ?? defaultMentor;
const wrap = (b: { mentor: string }, body: string) => {
  const m = mentorOf(b);
  return `<div style="font-family:Pretendard,Apple SD Gothic Neo,Malgun Gothic,sans-serif;color:#0a0f1c;line-height:1.6;max-width:560px">
    <p style="font-size:12px;letter-spacing:.18em;color:#215a98;margin:0 0 8px">ONAIR PLANET · 멘토링</p>${body}
    <p style="font-size:12px;color:#56607a;margin-top:24px">온에어플래닛 · ${esc(m.name)} 멘토 · ${esc(m.email)}</p></div>`;
};
const noteBox = (s: string) =>
  s ? `<p style="white-space:pre-wrap;background:#f6f8ff;border-radius:10px;padding:12px">${esc(s)}</p>` : "";
const link = (href: string, text: string) => `<p><a href="${esc(href)}" style="color:#215a98;font-weight:700">${text} →</a></p>`;

/** 새 신청 → 해당 멘토에게 */
export function mailNewRequest(b: Booking, adminUrl: string) {
  const m = mentorOf(b);
  return send(
    m.email,
    `[멘토링 신청] ${m.name} 멘토 · ${dateLabel(b.date)} ${b.hour}시 · ${b.org} ${b.name}`,
    wrap(
      b,
      `<h2 style="margin:0 0 12px">새 멘토링 신청이 들어왔습니다</h2>
      <p><b>멘토</b> ${esc(m.name)}<br/><b>일정</b> ${when(b)}<br/><b>신청자</b> ${esc(b.name)} · ${esc(b.org)}<br/><b>연락처</b> ${esc(b.phone)} · ${esc(b.email)}</p>
      ${noteBox(b.message || "(신청 내용 없음)")}${link(adminUrl, "관리 화면에서 확정하기")}`
    )
  );
}

/** 신청 접수 → 멘티에게 */
export function mailReceived(b: Booking, statusUrl: string) {
  const m = mentorOf(b);
  return send(
    b.email,
    `[온에어플래닛] ${m.name} 멘토 멘토링 신청이 접수되었습니다 · ${dateLabel(b.date)}`,
    wrap(
      b,
      `<h2 style="margin:0 0 12px">${esc(b.name)}님, 신청이 접수되었습니다</h2>
      <p><b>멘토</b> ${esc(m.name)}<br/><b>신청 일정</b> ${when(b)}</p>
      <p>멘토가 확인한 뒤 확정되면 메일로 알려 드립니다. 진행 상태는 아래 링크에서도 확인할 수 있습니다.</p>
      ${link(statusUrl, "신청 상태 확인하기")}`
    )
  );
}

/** 대면 장소 · 비대면 접속 링크 안내 */
const detailsBox = (b: Booking) => {
  const rows = [
    b.meeting_place && `<b>장소</b> ${esc(b.meeting_place)}`,
    b.meeting_link && `<b>접속 링크</b> <a href="${esc(b.meeting_link)}" style="color:#215a98;font-weight:700">${esc(b.meeting_link)}</a>`,
  ].filter(Boolean);
  return rows.length ? `<p style="border:1px solid #c9d9fb;border-radius:10px;padding:12px">${rows.join("<br/>")}</p>` : "";
};

/** 확정 또는 거절 → 멘티에게 (updated: 확정 뒤 장소·링크가 바뀐 경우) */
export function mailDecision(b: Booking, statusUrl: string, updated = false) {
  const m = mentorOf(b);
  const ok = b.status === "confirmed";
  const head = ok
    ? `<h2 style="margin:0 0 12px">${updated ? "멘토링 진행 정보가 바뀌었습니다" : "예약이 확정되었습니다"}</h2><p><b>멘토</b> ${esc(m.name)}<br/><b>일정</b> ${when(b)}</p>${detailsBox(b)}`
    : `<h2 style="margin:0 0 12px">신청하신 시간에는 진행이 어렵습니다</h2><p>신청 일정: ${when(b)}<br/>다른 가능한 시간으로 다시 신청해 주세요.</p>`;
  return send(
    b.email,
    ok
      ? `[온에어플래닛] ${m.name} 멘토 멘토링 ${updated ? "진행 정보 변경" : "예약이 확정되었습니다"} · ${dateLabel(b.date)}` : `[온에어플래닛] 멘토링 일정 조정이 필요합니다`,
    wrap(b, `${head}${noteBox(b.mentor_note)}${link(statusUrl, "신청 상태 확인하기")}`)
  );
}

const optionList = (p: Proposal) =>
  `<ol style="margin:8px 0;padding-left:20px">${p.options.map((o) => `<li>${dateLabel(o.date)} ${slotLabel(o.hour)}</li>`).join("")}</ol>`;

/** 역제안 → 해당 멘토에게 */
export function mailNewProposal(p: Proposal, adminUrl: string) {
  const m = mentorOf(p);
  return send(
    m.email,
    `[멘토링 역제안] ${m.name} 멘토 · ${p.org} ${p.name} · 후보 ${p.options.length}개`,
    wrap(
      p,
      `<h2 style="margin:0 0 12px">멘티가 다른 시간을 제안했습니다</h2>
      <p><b>신청자</b> ${esc(p.name)} · ${esc(p.org)}<br/><b>연락처</b> ${esc(p.phone)} · ${esc(p.email)}<br/><b>방식</b> ${meetingModeLabel(p.meeting_mode)}</p>
      ${optionList(p)}${noteBox(p.message)}${link(adminUrl, "관리 화면에서 시간 고르기")}`
    )
  );
}

/** 역제안 접수 → 멘티에게 */
export function mailProposalReceived(p: Proposal, statusUrl: string) {
  const m = mentorOf(p);
  return send(
    p.email,
    `[온에어플래닛] ${m.name} 멘토에게 시간 제안이 전달되었습니다`,
    wrap(
      p,
      `<h2 style="margin:0 0 12px">${esc(p.name)}님, 제안하신 시간이 전달되었습니다</h2>
      ${optionList(p)}<p>멘토가 이 중 한 시간을 고르면 예약이 확정되고 메일로 알려 드립니다.</p>${link(statusUrl, "제안 상태 확인하기")}`
    )
  );
}

/** 역제안 거절 → 멘티에게 */
export function mailProposalDeclined(p: Proposal, statusUrl: string) {
  const m = mentorOf(p);
  return send(
    p.email,
    `[온에어플래닛] ${m.name} 멘토 일정 조정이 필요합니다`,
    wrap(
      p,
      `<h2 style="margin:0 0 12px">제안하신 시간에는 진행이 어렵습니다</h2>${optionList(p)}${noteBox(p.mentor_note)}
      <p>멘토링 일정에서 열린 시간을 고르거나 다른 시간을 다시 제안해 주세요.</p>${link(statusUrl, "제안 상태 확인하기")}`
    )
  );
}

/** 프로젝트 초대 → 참가자에게 (QR은 본문에 넣고 파일로도 첨부) */
export function mailInvite(args: {
  mentor: string;
  to: string;
  name: string;
  projectName: string;
  intro: string;
  sessionsLine: string;
  url: string;
  password: string;
  qr: Buffer;
}) {
  const m = mentorOf(args);
  const pw = args.password
    ? `<p style="margin:4px 0"><b>비밀번호</b> <span style="font-family:monospace;font-size:15px;background:#f6f8ff;border-radius:6px;padding:2px 8px">${esc(args.password)}</span></p>`
    : "";
  return send(
    args.to,
    `[온에어플래닛 멘토링] ${args.projectName} 일정 신청 안내`,
    wrap(
      args,
      `<h2 style="margin:0 0 12px">${esc(args.name)}님, ${esc(args.projectName)} 일정 신청 안내드립니다</h2>
      ${args.intro ? `<p style="white-space:pre-wrap">${esc(args.intro)}</p>` : ""}
      <p style="margin:4px 0"><b>진행</b> ${esc(args.sessionsLine)}</p>
      <p style="margin:4px 0"><b>신청 링크</b> <a href="${esc(args.url)}" style="color:#215a98;font-weight:700">${esc(args.url)}</a></p>
      ${pw}
      <p style="margin:16px 0 6px">휴대폰으로 아래 QR을 찍어도 신청 페이지가 열립니다.</p>
      <img src="cid:signup-qr" alt="신청 페이지 QR" width="180" height="180" style="border:1px solid #dfe6f5;border-radius:12px" />
      <p>페이지에서 본인 이름에 체크하고 회차별로 원하는 시간을 고르면 바로 신청이 완료됩니다.</p>
      ${link(args.url, "신청 페이지 열기")}`
    ),
    [{ filename: "신청페이지-QR.png", content: args.qr, cid: "signup-qr" }],
    m.email
  );
}
