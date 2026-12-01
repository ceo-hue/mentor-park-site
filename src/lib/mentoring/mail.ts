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
/** 사이트 주소 (메일 속 이미지·링크용) */
const site = () => (process.env.SITE_URL || "https://onairplanet.com").replace(/\/$/, "");
const FONT = "Pretendard,'Apple SD Gothic Neo','Malgun Gothic','맑은 고딕',sans-serif";
/** 대표 그라데이션: 사이트의 홀로 띠(PROFILE·SCHEDULE·MENTOR)와 같은 파스텔 4색. 지원하지 않는 메일 앱은 연한 단색 */
const HOLO = "background-color:#e3e6ff;background-image:linear-gradient(115deg,#c6d6ff 0%,#f3d3ff 34%,#d2fff1 67%,#fff3c4 100%)";
/** 버튼: 예약 달력의 '신청 가능' 칸과 같은 파랑 그라데이션 */
const GRADIENT = "background-color:#3a74e0;background-image:linear-gradient(135deg,#3a74e0 0%,#5a63e6 100%)";

/** 모든 메일의 틀: 그라데이션 머리 + 흰 카드 + 멘토 서명 */
const wrap = (b: { mentor: string }, body: string, head: { word?: string; kicker?: string; title?: string; sub?: string } = {}) => {
  const m = mentorOf(b);
  return `<!doctype html><html><body style="margin:0;padding:0;background:#eef3ff">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef3ff;font-family:${FONT};color:#0a0f1c">
<tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px">
  <tr><td style="${HOLO};border-radius:22px 22px 0 0;padding:0;line-height:0;font-size:0">
    <img src="${site()}/mentoring/mail/holo-${(head.word ?? "MENTORING").toLowerCase()}.gif?v=2" width="600" height="150" alt="ONAIR PLANET · ${esc(head.word ?? "MENTORING")}" style="display:block;width:100%;max-width:600px;height:auto;border:0;border-radius:22px 22px 0 0" />
  </td></tr>
  <tr><td style="background:#ffffff;border-radius:0 0 22px 22px;padding:26px 28px 28px;font-size:15px;line-height:1.7;box-shadow:0 18px 40px -28px rgba(33,90,152,.45)">
    ${head.title ? `<h1 style="margin:0;font-size:25px;line-height:1.3;font-weight:900;color:#0a0f1c;letter-spacing:-.01em">${esc(head.title)}</h1>` : ""}
    ${head.sub ? `<p style="margin:4px 0 0;font-size:14px;font-weight:600;color:#33405a">${esc(head.sub)}</p>` : ""}
    ${head.kicker ? `<p style="margin:10px 0 0"><span style="display:inline-block;background:#f3f6ff;border:1px solid #dfe6f5;border-radius:999px;padding:4px 12px;font-size:12px;font-weight:800;color:#0a0f1c">${esc(head.kicker)}</span></p>` : ""}
    ${head.title ? `<div style="height:1px;background:#e3e9f6;margin:22px 0"></div>` : ""}
    ${body}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:28px;border-top:1px solid #e3e9f6">
      <tr>
        <td width="56" style="padding-top:18px;vertical-align:top"><img src="${site()}/mentoring/photo.jpg" width="44" height="58" alt="" style="display:block;border-radius:10px;object-fit:cover" /></td>
        <td style="padding-top:18px;vertical-align:top;font-size:13px;line-height:1.6;color:#56607a">
          <b style="color:#0a0f1c;font-size:14px">${esc(m.name)} 멘토</b><br/>${esc(m.title)}<br/>
          <a href="mailto:${esc(m.email)}" style="color:#215a98;text-decoration:none">${esc(m.email)}</a> · <a href="${site()}" style="color:#215a98;text-decoration:none">onairplanet.com</a>
        </td>
      </tr>
    </table>
  </td></tr>
  <tr><td style="padding:14px 8px 0;text-align:center;font-size:11px;color:#8a93a8">이 메일은 온에어플래닛 멘토링 일정 안내를 위해 발송되었습니다. 문의는 이 메일에 회신해 주세요.</td></tr>
</table>
</td></tr></table></body></html>`;
};
/** 그라데이션 버튼 */
const button = (href: string, text: string) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 6px"><tr><td style="${GRADIENT};border-radius:14px;box-shadow:0 10px 22px -12px rgba(58,116,224,.9)">
    <a href="${esc(href)}" style="display:inline-block;padding:15px 30px;font-size:16px;font-weight:800;color:#ffffff;text-decoration:none">${esc(text)} &rarr;</a>
  </td></tr></table>`;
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

export type InviteArgs = {
  mentor: string;
  to: string;
  name: string;
  projectName: string;
  intro: string;
  sessions: { no: number; mode: "remote" | "in_person"; title: string; period: string }[];
  url: string;
  password: string;
  qr: Buffer;
};

/** 초대 메일 제목·본문 (보내기와 미리보기가 함께 쓴다) */
export function buildInvite(args: InviteArgs) {
  const m = mentorOf(args);
  const modeChip = (mode: "remote" | "in_person") =>
    mode === "remote"
      ? `<span style="display:inline-block;border-radius:999px;padding:2px 10px;font-size:12px;font-weight:800;background:#f0e8ff;color:#59368f;border:1px solid #c9b8ec">비대면</span>`
      : `<span style="display:inline-block;border-radius:999px;padding:2px 10px;font-size:12px;font-weight:800;background:#e5efff;color:#204b83;border:1px solid #a5c6f2">대면</span>`;
  const sessionRows = args.sessions
    .map(
      (x) => `<tr><td style="padding:0 0 10px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e3e9f6;border-radius:14px;background:#f8faff">
        <tr><td style="padding:14px 16px">
          <span style="display:inline-block;border-radius:999px;padding:2px 10px;font-size:12px;font-weight:900;background:#0a0f1c;color:#ffffff">${x.no}회차</span>
          ${modeChip(x.mode)}
          <span style="font-size:12px;font-weight:700;color:#56607a;font-family:monospace">&nbsp;${esc(x.period)}</span>
          <p style="margin:8px 0 0;font-size:15px;font-weight:800;color:#0a0f1c">${esc(x.title)}</p>
        </td></tr>
      </table></td></tr>`
    )
    .join("");
  const step = (n: string, t: string, d: string) =>
    `<td width="33%" style="padding:0 4px;vertical-align:top"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e3e9f6;border-radius:12px"><tr><td style="padding:12px">
      <p style="margin:0;font-size:20px;font-weight:900;color:#4289d8;font-family:monospace">${n}</p>
      <p style="margin:2px 0 0;font-size:13px;font-weight:800">${t}</p><p style="margin:2px 0 0;font-size:12px;color:#56607a;line-height:1.5">${d}</p>
    </td></tr></table></td>`;
  // 신청 버튼과 비밀번호를 나란히 두 칸으로 (긴 주소 글자는 보이지 않게)
  const tile = (inner: string, style: string) =>
    `<td width="50%" style="padding:0 5px;vertical-align:top"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-radius:16px;${style}"><tr><td style="padding:16px 18px;height:72px;vertical-align:middle">${inner}</td></tr></table></td>`;
  const access = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:22px 0 4px;table-layout:fixed"><tr>
      ${tile(
        `<a href="${esc(args.url)}" style="display:block;text-decoration:none;color:#ffffff">
          <span style="display:block;font-size:11px;letter-spacing:.16em;font-weight:800;color:rgba(255,255,255,.82)">STEP 1 · 신청</span>
          <span style="display:block;margin-top:6px;font-size:18px;font-weight:900;color:#ffffff">신청 페이지 열기 &rarr;</span></a>`,
        `${GRADIENT};box-shadow:0 12px 24px -14px rgba(58,116,224,.95)`
      )}
      ${tile(
        `<span style="display:block;font-size:11px;letter-spacing:.16em;font-weight:800;color:#215a98">STEP 2 · 비밀번호</span>
         ${
           args.password
             ? `<span style="display:inline-block;margin-top:6px;font-family:Menlo,Consolas,monospace;font-size:19px;font-weight:800;letter-spacing:.08em;color:#0a0f1c">${esc(args.password)}</span>`
             : `<span style="display:block;margin-top:6px;font-size:13px;font-weight:700;color:#33405a">따로 안내드린 비밀번호를 입력해 주세요</span>`
         }`,
        "background:#f3f6ff;border:1px solid #c9d9fb"
      )}
    </tr></table>
    <p style="margin:8px 5px 0;font-size:12px;color:#8a93a8">신청 페이지를 열고 비밀번호를 입력하면 일정을 볼 수 있습니다.</p>`;
  const body = `
    <p style="margin:0;font-size:17px;font-weight:800">${esc(args.name)}님, 안녕하세요.</p>
    ${args.intro ? `<p style="margin:12px 0 0;white-space:pre-wrap;color:#33405a">${esc(args.intro)}</p>` : ""}

    <p style="margin:26px 0 10px;font-size:11px;letter-spacing:.18em;font-weight:800;color:#215a98">SESSIONS · 진행 회차</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${sessionRows}</table>

    ${access}

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:22px;border-radius:16px;background:#f3f6ff">
      <tr>
        <td width="150" style="padding:16px;vertical-align:middle"><img src="cid:signup-qr" width="130" height="130" alt="신청 페이지 QR" style="display:block;border-radius:10px;background:#ffffff;border:1px solid #dfe6f5" /></td>
        <td style="padding:16px 16px 16px 0;vertical-align:middle">
          <p style="margin:0;font-size:11px;letter-spacing:.18em;font-weight:800;color:#215a98">QR · 휴대폰으로 바로</p>
          <p style="margin:6px 0 0;font-size:14px;font-weight:700">카메라로 QR을 찍으면 신청 페이지가 열립니다.</p>
          <p style="margin:4px 0 0;font-size:12px;color:#56607a">QR 이미지는 첨부 파일로도 함께 보내 드렸습니다.</p>
        </td>
      </tr>
    </table>

    <p style="margin:26px 0 10px;font-size:11px;letter-spacing:.18em;font-weight:800;color:#215a98">HOW TO · 신청 방법</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      ${step("01", "이름 체크", "명단에서 본인 이름을 고릅니다")}
      ${step("02", "시간 선택", "회차별로 원하는 시간을 고릅니다")}
      ${step("03", "신청 완료", "누르면 바로 확정됩니다")}
    </tr></table>`;
  return {
    subject: `[온에어플래닛 멘토링] ${args.projectName} 일정 신청 안내`,
    html: wrap(args, body, { word: "INVITATION", title: args.projectName, sub: "1:1 맞춤 멘토링 일정 신청 안내", kicker: `${m.name} 멘토 · 1회 1시간` }),
    replyTo: m.email,
  };
}

/** 프로젝트 초대 → 참가자에게 (QR은 본문에 넣고 파일로도 첨부) */
export function mailInvite(args: InviteArgs) {
  const mail = buildInvite(args);
  return send(args.to, mail.subject, mail.html, [{ filename: "신청페이지-QR.png", content: args.qr, cid: "signup-qr" }], mail.replyTo);
}
