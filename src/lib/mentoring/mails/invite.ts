import type { Booking, Proposal } from "../config";
import type { MailKind, MailTexts } from "../mailText";
import { send } from "./send";
import { GRADIENT, button, chip, esc, mentorOf, noteBox, sectionLabel, site, wrap } from "./layout";
import { bookingCard, bookingVars, composed } from "./compose";
import { optionList, proposalVars } from "./booking";

/** 명단 참가자 신청 안내 메일과 문구 편집기 미리보기 */

export type InviteArgs = {
  mentor: string;
  to: string;
  name: string;
  org?: string;
  projectName: string;
  intro: string;
  mail?: MailTexts | null;
  sessions: { no: number; mode: "remote" | "in_person"; title: string; period: string }[];
  url: string;
  password: string;
  qr: Buffer;
  /** false면 멘토가 확인한 뒤 확정 (신청 방법 3단계 문구가 달라진다) */
  instant?: boolean;
};

/** 초대 메일 제목·본문 (보내기와 미리보기가 함께 쓴다) */
export function buildInvite(args: InviteArgs) {
  const m = mentorOf(args);
  const project = { name: args.projectName, intro: args.intro, mail: args.mail };
  const c = composed("invite", project, {
    이름: args.name,
    소속: args.org ?? "",
    멘토: m.name,
    프로젝트: args.projectName,
    소개: args.intro,
    일시: "",
    회차: `${args.sessions.length}회`,
    방식: "",
    장소: "",
    접속링크: "",
  });
  const sessionRows = args.sessions
    .map(
      (x) => `<tr><td style="padding:0 0 10px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e3e9f6;border-radius:14px;background:#f8faff">
        <tr><td style="padding:14px 16px">
          ${chip(`${x.no}회차`, "ink")} ${chip(x.mode === "remote" ? "비대면" : "대면", x.mode)}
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
          <span style="display:block;font-size:12px;letter-spacing:.02em;font-weight:800;color:rgba(255,255,255,.82)">1단계 · 신청</span>
          <span style="display:block;margin-top:6px;font-size:18px;font-weight:900;color:#ffffff">신청 페이지 열기 &rarr;</span></a>`,
        `${GRADIENT};box-shadow:0 12px 24px -14px rgba(58,116,224,.95)`
      )}
      ${tile(
        `<span style="display:block;font-size:12px;letter-spacing:.02em;font-weight:800;color:#215a98">2단계 · 비밀번호</span>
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
    ${c.lead}
    ${args.sessions.length ? `${sectionLabel("진행 회차")}<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${sessionRows}</table>` : ""}
    ${access}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:22px;border-radius:16px;background:#f3f6ff">
      <tr>
        <td width="150" style="padding:16px;vertical-align:middle"><img src="cid:signup-qr" width="130" height="130" alt="신청 페이지 QR" style="display:block;border-radius:10px;background:#ffffff;border:1px solid #dfe6f5" /></td>
        <td style="padding:16px 16px 16px 0;vertical-align:middle">
          <p style="margin:0;font-size:12px;letter-spacing:.02em;font-weight:800;color:#215a98">휴대폰으로 바로</p>
          <p style="margin:6px 0 0;font-size:14px;font-weight:700">카메라로 QR을 찍으면 신청 페이지가 열립니다.</p>
          <p style="margin:4px 0 0;font-size:12px;color:#56607a">QR 이미지는 첨부 파일로도 함께 보내 드렸습니다.</p>
        </td>
      </tr>
    </table>
    ${sectionLabel("신청 방법")}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      ${step("01", "이름 체크", "명단에서 본인 이름을 고릅니다")}
      ${step("02", "시간 선택", "회차별로 원하는 시간을 고릅니다")}
      ${args.instant === false ? step("03", "신청 접수", "멘토가 확인한 뒤 확정 메일을 드립니다") : step("03", "신청 완료", "누르면 바로 확정됩니다")}
    </tr></table>`;
  return {
    subject: c.subject,
    html: wrap(args, body, { word: "INVITATION", title: c.title, sub: c.sub }),
    replyTo: m.email,
  };
}

/** 프로젝트 초대 → 참가자에게 (QR은 본문에 넣고 파일로도 첨부) */
export function mailInvite(args: InviteArgs) {
  const mail = buildInvite(args);
  return send(args.to, mail.subject, mail.html, [{ filename: "신청페이지-QR.png", content: args.qr, cid: "signup-qr" }], mail.replyTo);
}


/** 저장 전 문구로 메일 모양을 그린다. 예시 값으로 채운다 */
export function previewMail(kind: MailKind, project: { mentor: string; name: string; intro: string; mail: MailTexts; plan: { no: number; mode: "remote" | "in_person"; title: string; period: string }[] }, sample: { name: string; org: string }, qrDataUrl: string) {
  if (kind === "invite") {
    const mail = buildInvite({
      mentor: project.mentor,
      to: "",
      name: sample.name,
      org: sample.org,
      projectName: project.name,
      intro: project.intro,
      mail: project.mail,
      sessions: project.plan,
      url: `${site()}/mentoring`,
      password: "비밀번호",
      qr: Buffer.from(""),
    });
    return { subject: mail.subject, html: mail.html.replace("cid:signup-qr", qrDataUrl) };
  }
  const first = project.plan[0];
  const b: Booking = {
    id: "preview",
    token: "preview",
    mentor: project.mentor,
    date: "2026-12-08",
    hour: 14,
    meeting_mode: first?.mode ?? "in_person",
    name: sample.name,
    org: sample.org,
    email: "",
    phone: "",
    message: "",
    status: kind === "declined" ? "declined" : "confirmed",
    mentor_note: kind === "received" || kind.startsWith("proposal") ? "" : "준비물: 노트북, IR 자료 초안",
    meeting_place: first?.mode === "remote" ? "" : "서울 관악구 ○○로 12, 3층 회의실",
    meeting_link: first?.mode === "remote" ? "https://meet.google.com/abc-defg-hij" : "",
    project: "preview",
    session_no: first ? first.no : null,
    session_done: false,
    created_at: "",
    decided_at: null,
  };
  const proj = { name: project.name, intro: project.intro, mail: project.mail };
  if (kind === "proposal_received" || kind === "proposal_declined") {
    const p: Proposal = {
      id: "preview", token: "preview", mentor: project.mentor, project: "preview",
      options: [{ date: "2026-12-09", hour: 10 }, { date: "2026-12-10", hour: 15 }],
      meeting_mode: b.meeting_mode, name: sample.name, org: sample.org, email: "", phone: "", message: "",
      status: kind === "proposal_declined" ? "declined" : "requested", mentor_note: kind === "proposal_declined" ? "이번 주는 어렵습니다. 다음 주로 다시 제안해 주세요." : "",
      booking_token: null, created_at: "", decided_at: null,
    };
    const c = composed(kind, proj, proposalVars(p, proj));
    const extra = kind === "proposal_declined" ? noteBox(p.mentor_note) : "";
    return { subject: c.subject, html: wrap(p, `${c.lead}${optionList(p)}${extra}${button("#", "제안 상태 확인하기")}`, { title: c.title, sub: c.sub }) };
  }
  if (kind === "received") b.status = "requested";
  if (kind === "cancelled") b.status = "cancelled";
  const c = composed(kind, proj, bookingVars(b, proj));
  const body = kind === "received"
    ? `${c.lead}${bookingCard(b)}${button("#", "신청 상태 확인하기")}`
    : `${c.lead}${bookingCard(b)}${noteBox(b.mentor_note)}${button("#", kind === "declined" || kind === "cancelled" ? "다른 시간 고르기" : "신청 상태 확인하기")}`;
  return { subject: c.subject, html: wrap(b, body, { title: c.title, sub: c.sub }) };
}
